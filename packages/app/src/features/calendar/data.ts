import {
  fetchAssets,
  fetchChecklistsEnsured,
  fetchCareDays,
  fetchCareRecords,
  fetchUpcomingNotes,
  fetchHolidays,
  fetchMe,
  fetchPartner,
  fetchSpace,
  qk,
  subscribeCares,
  type CareDay,
} from '@sweetwo/api';
import {
  addDays,
  careDatesInMonth,
  coupleOf,
  formatDayWeekday,
  moneyDates,
  nextCareDate,
  overdueDate,
  pickMyChecklist,
  recordDate,
  todayKst,
  type BaseDay,
  type MoneyDate,
  withinDays,
} from '@sweetwo/core';
import { useSkeletonHold } from '@sweetwo/ui';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { track } from '../../shared/analytics';
import { baseDayOf } from '../salary';
import { copy } from './copy';

/**
 * 상대가 경조사를 넣거나 고치거나 기록하면(Realtime care_day·care_record, 2026-11-12 QA 9구간 S9-03) 바로 다시 읽음.
 * 캘린더 화면(useCalendarData)에서 한 번
 */
export function useCareRealtime(spaceId: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!spaceId) return;
    return subscribeCares(spaceId, () => {
      for (const k of [qk.careDays, qk.careRecords, qk.carePhotos])
        void qc.invalidateQueries({ queryKey: k });
    });
  }, [spaceId, qc]);
}

/**
 * 화면을 지우지 않는 로딩(2026-12-08, shared/screen-load.ts)이 미리 받아 둘 것.
 * **Y-04가 처음 그릴 때 기다리는 것(아래 `loading`)과 같아야** 뼈대 없이 바로 내용이 나온다.
 */
export const calendarData = (qc: QueryClient) => [
  qc.ensureQueryData({ queryKey: qk.me, queryFn: fetchMe }),
  qc.ensureQueryData({ queryKey: qk.space, queryFn: fetchSpace }),
  qc.ensureQueryData({ queryKey: qk.partner, queryFn: fetchPartner }),
  qc.ensureQueryData({ queryKey: qk.assets, queryFn: fetchAssets }),
  qc.ensureQueryData({ queryKey: qk.careDays, queryFn: fetchCareDays }),
  qc.ensureQueryData({ queryKey: qk.careRecords, queryFn: fetchCareRecords }),
  qc.ensureQueryData({ queryKey: qk.holidays, queryFn: fetchHolidays, staleTime: 24 * 3_600_000 }),
  qc.ensureQueryData({
    queryKey: qk.checklists(todayKst()),
    queryFn: () => fetchChecklistsEnsured(todayKst()),
  }),
];

/** 쓸 곳 메모 날짜를 읽는 범위(앞뒤로 넉넉히, KST 날짜) */
const NOTE_FROM = '2000-01-01';
const NOTE_TO = '2099-12-31';

// 캘린더 재료(24, 재기획): 경조사와 기록, 공휴일, 금융 일정(월급날, 월급날 확인 목록 안내 띠, 저금 항목 기한, 자산·대출 만기).
// 금융 일정 계산은 core rules/calendar `moneyDates`.
export function useCalendarData() {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const space = useQuery({ queryKey: qk.space, queryFn: fetchSpace });
  const partner = useQuery({ queryKey: qk.partner, queryFn: fetchPartner });
  const assets = useQuery({ queryKey: qk.assets, queryFn: fetchAssets });
  // 안 낸 쓸 곳 메모 날짜(W-14, 24 v2.2). 날짜가 있는 것 모두(달력은 앞뒤 달로 넘겨 봄). 못 읽어도 캘린더는 그대로
  const notes = useQuery({
    queryKey: qk.upcomingNotes(NOTE_FROM, NOTE_TO),
    queryFn: () => fetchUpcomingNotes(NOTE_FROM, NOTE_TO),
  });
  const cares = useQuery({ queryKey: qk.careDays, queryFn: fetchCareDays });
  const records = useQuery({ queryKey: qk.careRecords, queryFn: fetchCareRecords });
  const holidays = useQuery({
    queryKey: qk.holidays,
    queryFn: fetchHolidays,
    staleTime: 24 * 3_600_000,
  });
  // 월급날 확인 목록 안내(2026-11-15 W-05 없앰)는 손 줄이 남았을 때만. 못 읽으면 안내 없음(홈 H-11과 같은 재료)
  const today = todayKst();
  const lists = useQuery({
    queryKey: qk.checklists(today),
    queryFn: () => fetchChecklistsEnsured(today),
    enabled: !!me.data?.onboarding_done_at,
  });
  const all = [me, space, partner, assets, cares, records, holidays];
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  const loading = useSkeletonHold(
    all.some((q) => q.isLoading) || (!!me.data?.onboarding_done_at && lists.isPending),
  );
  // 못 불러옴(13 공통 상태 7번, 2026-11-12 QA 9구간 S9-02): 빈 상태·목록으로 튕기기 대신 오류 카드 + ‘다시 시도’
  const failed = all.some((q) => q.isError);
  const retry = () => all.forEach((q) => void q.refetch());
  useCareRealtime(space.data?.id);
  const sp = space.data;
  const c = me.data && sp ? coupleOf(me.data, sp, partner.data ?? null) : null;
  // 월급날·확인 목록 안내: 공동 확인 목록을 만드는 날 하나(2026-11-30 늘 공동, ADR 0011, 월급 탭과 같은 baseDayOf)
  const baseDay: BaseDay | null = c && me.data && sp ? baseDayOf(me.data, sp) : null;
  const paydays: { name: string; day: BaseDay | null }[] = !c ? [] : [{ name: '', day: baseDay }];
  const reviewDay: BaseDay | null = baseDay;
  const mine = pickMyChecklist(lists.data ?? [], me.data?.id ?? '');
  const reviewFor =
    mine && mine.pay_check_line.some((l) => l.state === 'wait') ? addDays(mine.cycle_end, 1) : null;

  const holidayList = holidays.data ?? [];
  const holidaySet = new Set(holidayList.map((h) => h.date));
  /** 그 날 공휴일 */
  const holidayOf = (date: string) => holidayList.find((h) => h.date === date) ?? null;
  // 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 저축·투자 기한 일정은 없앴다
  const monthOf = (y: number, m: number) =>
    moneyDates(y, m, {
      holidays: holidaySet,
      shift: sp?.holiday_shift ?? true,
      paydays,
      reviewDay,
      reviewFor,
      maturities: (assets.data ?? [])
        .filter((a) => a.maturity_date)
        .map((a) => ({ id: a.id, name: a.name, date: a.maturity_date ?? '' })),
      yearlyGoals: [],
      notes: (notes.data ?? [])
        .filter((n) => n.due_on)
        .map((n) => ({ name: n.name, date: n.due_on ?? '', goal: n.goal_id })),
    });
  const careList = cares.data ?? [];
  /** 그 달 경조사(날짜, 경조사) */
  const caresOf = (y: number, m: number) =>
    careList
      .flatMap((x) => careDatesInMonth(x, y, m).map((date) => ({ date, care: x })))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  /** 다음 날짜 순(날짜 없는 날, 지난 한 번인 날은 뺌) */
  const upcoming = careList
    .map((x) => ({ care: x, date: nextCareDate(x, today) }))
    .filter((x): x is { care: CareDay; date: string } => x.date !== null && x.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const recordList = records.data ?? [];
  const recordedOf = (careId: string) => (date: string) =>
    recordList.some((r) => r.care_day_id === careId && r.occurs_on === date);
  /** 기록할 회차(‘다녀왔어요’ → Y-08) */
  const recordOn = (x: CareDay) => recordDate(x, today, recordedOf(x.id));
  /** 기록 없이 7일 지난 날(Y-04 맨 위, Y-05 ‘지남’) */
  const overdue = careList
    .map((x) => ({ care: x, date: overdueDate(x, today, recordedOf(x.id)) }))
    .filter((x): x is { care: CareDay; date: string } => x.date !== null)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    loading,
    failed,
    retry,
    holidayOf,
    holidayList,
    holidays: holidaySet,
    records: recordList,
    recordOn,
    overdue,
    monthOf,
    caresOf,
    upcoming,
    cares: careList,
    couple: c,
    me: me.data ?? null,
    space: sp ?? null,
    today,
  };
}

/** 금융 일정 한 줄: 라벨, 갈 곳 이름, 경로(24 ‘캘린더 범위’ 표) */
/** withWeekday: 다가오는 일정 목록은 날짜 자리를 까닭이 대신해 요일까지(“25일이 공휴일이라 24일 목요일로 앞당겼어요”) */
export function moneyLine(d: MoneyDate, withWeekday = false) {
  const label =
    d.kind === 'payday'
      ? copy.money.payday(d.name)
      : d.kind === 'review'
        ? copy.money.review
        : d.kind === 'goal'
          ? copy.money.goal(d.name)
          : d.kind === 'note'
            ? copy.money.note(d.name)
            : copy.money.maturity(d.name);
  const to =
    d.kind === 'payday'
      ? '/salary'
      : d.kind === 'review'
        ? '/salary'
        : d.kind === 'maturity'
          ? `/assets/${d.ref ?? ''}`
          : d.kind === 'note'
              ? `/salary/items/${d.ref ?? ''}/notes`
              : `/salary/items/${d.ref ?? ''}`;
  // 주말·공휴일이라 앞당긴 월급날은 까닭 한마디(“25일이 토요일이라 24일로 앞당겼어요”, 2026-11-16 R4-9)
  const why = d.moved
    ? copy.money.moved(
        Number(d.moved.from.slice(8, 10)),
        d.moved.why,
        withWeekday ? formatDayWeekday(d.date) : `${Number(d.date.slice(8, 10))}일`,
      )
    : undefined;
  return { label, go: copy.go[d.kind], to, why };
}

/**
 * 분석 event_recorded의 종류(32 4-5, 2026-11-12 S9-05): 이름 칩 kind → 생일 / 명절·어버이날 / 결혼기념일 / 행사 / 그 밖 [확인 필요]
 */
export function careEventType(kind: string) {
  if (kind === 'birthday') return 'birthday' as const;
  if (kind === 'seollal' || kind === 'chuseok' || kind === 'parents_day') return 'holiday' as const;
  if (kind === 'anniversary' || kind === 'dating_anniversary') return 'anniversary' as const;
  if (kind === 'event') return 'family_event' as const;
  return 'etc' as const;
}
/** 쓴 돈과 금액 메모 비교(금액 메모가 없으면 null) */
export const vsBudget = (amount: number, budget: number) =>
  budget <= 0 ? null : amount < budget ? 'under' : amount === budget ? 'on' : 'over';

/** 확인 목록 안내 띠가 보는 월급(띠 끝 다음 날 = 다음 월급날, 보는 체크리스트는 그 전 달 월급) */
export const reviewMonth = (bandEnd: string) => {
  const m = Number(addDays(bandEnd, 1).slice(5, 7));
  return m === 1 ? 12 : m - 1;
};

// 2026-12-04 사용자 결정 ‘확인창 기준’: 경조사 고치기 Toast ‘되돌리기’(careUndo)는 없앰.
// 값 수정은 되돌리기 없이 그냥 저장하고, 지우기만 확인창으로 묻는다(shared/confirm.tsx)

/** 같이 쓰는 경조사를 고침(32 4-6 shared_item_changed care_day): 상대 알림이 가는 동작(추가, 메모)만, 연결된 커플만 */
export const trackCareShared = (linked: boolean) => {
  if (linked) track('shared_item_changed', { item_type: 'care_day', linked: true });
};

/**
 * 다가오는 일정 n개(홈 H-16 ‘다가오는 날’ 상자, 2026-11-20): 경조사(다음 날짜) + 금융 일정(월급날·확인 목록은 뺌) 중
 * 오늘부터 60일 안, 이른 순, 같은 날이면 경조사 먼저, 같은 반복 일정(월세 매달 1일)은 가장 가까운 회차 하나만. 날짜 계산은 홈 H-08과 같은 재료(`monthOf`·`upcoming`)
 */
/**
 * 홈 H-08 캘린더 타일 값 한 줄(2026-12-17 사용자 결정 “가장 가까운 공휴일이나 일정을 항상 넣어서
 * 비어 있을 일이 없도록”): 60일 안 일정(경조사·금융)이 있으면 그 첫 줄, 없으면 **가장 가까운 공휴일**.
 * 공휴일까지 없을 때만 null(그때는 안내 문구)
 */
export function nextCalendarItem(
  d: Pick<ReturnType<typeof useCalendarData>, 'today' | 'upcoming' | 'monthOf' | 'holidayList'>,
): { label: string; date: string; care: boolean; careId?: string } | null {
  const [first] = upcomingSchedules(d, 1);
  if (first) return first;
  const holiday = d.holidayList
    .filter((h) => h.date >= d.today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  // 대체공휴일 이름의 꼬리말(“… (대체)”)은 한 줄에 길어 떼고 보여 준다
  return holiday
    ? { label: holiday.name.replace(/\s*\(.*\)$/, '').trim(), date: holiday.date, care: false }
    : null;
}

export function upcomingSchedules(
  d: Pick<ReturnType<typeof useCalendarData>, 'today' | 'upcoming' | 'monthOf'>,
  n: number,
): { label: string; date: string; care: boolean; careId?: string }[] {
  const [y, mo] = d.today.split('-').map(Number) as [number, number];
  const money = [0, 1, 2]
    .map((k) => {
      const t = y * 12 + (mo - 1) + k;
      return [Math.floor(t / 12), (t % 12) + 1] as const;
    })
    .flatMap(([yy, mm]) => d.monthOf(yy, mm).dates)
    .filter((x) => x.kind !== 'payday' && x.kind !== 'review')
    .filter((x) => x.date >= d.today && withinDays(d.today, x.date, 60))
    // 2026-12-02 자동 줄을 없애 매달 되풀이되는 금융 일정이 없어짐(회차 추리기도 없앰)
    .map((x) => ({ label: moneyLine(x).label, date: x.date, care: false }));
  const care = d.upcoming
    .filter((x) => withinDays(d.today, x.date, 60))
    .map((x) => ({ label: x.care.name, date: x.date, care: true, careId: x.care.id }));
  return [...care, ...money]
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.care) - Number(a.care))
    .slice(0, n);
}
