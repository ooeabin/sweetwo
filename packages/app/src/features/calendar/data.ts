import {
  fetchCareDays,
  fetchCareRecords,
  fetchHolidays,
  fetchMe,
  fetchPartner,
  fetchSpace,
  qk,
  subscribeCares,
  type CareDay,
} from '@sweetwo/api';
import {
  careDatesInMonth,
  coupleOf,
  moneyDates,
  nextCareDate,
  overdueDate,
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
  qc.ensureQueryData({ queryKey: qk.careDays, queryFn: fetchCareDays }),
  qc.ensureQueryData({ queryKey: qk.careRecords, queryFn: fetchCareRecords }),
  qc.ensureQueryData({ queryKey: qk.holidays, queryFn: fetchHolidays, staleTime: 24 * 3_600_000 }),
];

/** 일정 주인 고르기에서 쓰는 사람 정보(2026-12-28) */
export const useMe = () => useQuery({ queryKey: qk.me, queryFn: fetchMe });
export const usePartner = () => useQuery({ queryKey: qk.partner, queryFn: fetchPartner });
export const useSpace = () => useQuery({ queryKey: qk.space, queryFn: fetchSpace });

// 금융 일정은 날짜만 읽는다. 달력을 여는 동작으로 월 수입 확인 목록을 만들지 않는다.
export function useCalendarData() {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const space = useQuery({ queryKey: qk.space, queryFn: fetchSpace });
  const partner = useQuery({ queryKey: qk.partner, queryFn: fetchPartner });
  const cares = useQuery({ queryKey: qk.careDays, queryFn: fetchCareDays });
  const records = useQuery({ queryKey: qk.careRecords, queryFn: fetchCareRecords });
  const holidays = useQuery({
    queryKey: qk.holidays,
    queryFn: fetchHolidays,
    staleTime: 24 * 3_600_000,
  });
  const today = todayKst();
  const all = [me, space, partner, cares, records, holidays];
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  const loading = useSkeletonHold(all.some((q) => q.isLoading));
  // 못 불러옴(13 공통 상태 7번, 2026-11-12 QA 9구간 S9-02): 빈 상태·목록으로 튕기기 대신 오류 카드 + ‘다시 시도’
  const failed = all.some((q) => q.isError);
  const retry = () => all.forEach((q) => void q.refetch());
  useCareRealtime(space.data?.id);
  const sp = space.data;
  const c = me.data && sp ? coupleOf(me.data, sp, partner.data ?? null) : null;
  /**
   * 월 수입날(2026-12-28 사용자 결정 ‘파트너 월 수입날도 보이게, 둘 다 이름을 붙여’):
   * 두 사람의 월 수입날을 각각 이름과 함께 보여 준다(“찬우 월 수입날”). 같은 날이면 이름 없이 한 줄.
   * 예전에는 월 수입 계획의 공동 기준일 하나만 보여 줬다
   */
  const baseDay: BaseDay | null = c && me.data && sp ? baseDayOf(me.data, sp) : null;
  const paydays: { name: string; day: BaseDay | null }[] = !c
    ? []
    : !c.joined || c.myPayday === c.partnerPayday || c.partnerPayday === null
      ? [{ name: '', day: c.myPayday ?? baseDay }]
      : [
          { name: c.myName, day: c.myPayday },
          { name: c.partnerName, day: c.partnerPayday },
        ];
  const holidayList = holidays.data ?? [];
  const holidaySet = new Set(holidayList.map((h) => h.date));
  /** 그 날 공휴일 */
  const holidayOf = (date: string) => holidayList.find((h) => h.date === date) ?? null;
  /**
   * 2026-12-28 사용자 결정 “월 수입·자산 관리·캘린더의 기능을 모두 분리할 거임”:
   * 캘린더는 다른 탭의 날짜를 더 이상 읽지 않는다 — 자산·부채 만기, 사용할 곳 메모(W-14),
   * 저축·투자 기한(2026-12-17에 이미 없앰)은 달력·다가오는 일정·금융 일정 어디에도 보이지 않는다.
   * 남는 금융 일정은 월 수입날 하나뿐이고, 돈 이야기는 캘린더에 직접 적은 금액 메모로만 한다
   */
  const monthOf = (y: number, m: number) =>
    moneyDates(y, m, {
      holidays: holidaySet,
      shift: sp?.holiday_shift ?? true,
      paydays,
      reviewDay: null,
      maturities: [],
      yearlyGoals: [],
      notes: [],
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

/** 금융 일정은 읽기 전용이다. 다른 기능의 편집 경로나 이동 버튼을 만들지 않는다. */
export function moneyLine(d: MoneyDate) {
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
  return { label };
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
/** 사용한 돈과 금액 메모 비교(금액 메모가 없으면 null) */
export const vsBudget = (amount: number, budget: number) =>
  budget <= 0 ? null : amount < budget ? 'under' : amount === budget ? 'on' : 'over';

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
