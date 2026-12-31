import { addDays } from '../date';
import type { MoneyDate, MoneyKind } from './calendar';

// 달력 Y-04 K안(docs/spec/24-calendar.md, 2026-11-24): 칸 그림 키 표(한 곳), 달 요약 줄, 칸 숫자 상태, 한 주로 접기.
// 그림 파일 이름 = 키. 파일이 아직 없으면 화면이 그림 칸을 그리지 않는다(Illustrations 숨김 규칙).

/** 경조사 그림 키 12개(docs/design/assets/Illustrations.md 10번 1~12). 순서 = 일정 시트 그림 고르기 격자 순서 */
export const CARE_ART_KEYS = [
  // 2026-12-28 사용자 결정 ‘하트를 제일 처음으로 옮기고 기본 선택 이모지로’
  'heart',
  // 2026-12-29 사용자 결정 ‘밥상·카네이션·청사초롱 같은 것 대신 여행 등 좀 더 일상적인 걸로’:
  // 제사·명절 느낌의 그림(users-three 밥상, flower-tulip 카네이션, moon-stars 청사초롱, house 리스)을 빼고
  // 이미 있는 일상 그림(여행·밥 약속·카페·데이트·모임·취미·장보기·운동·반려동물(냥이 발자국)·캠핑)으로 채웠다
  'cake',
  'gift',
  'diamond',
  'pick-travel',
  'pick-camping',
  'spend-eat-out',
  'spend-date',
  'pick-gathering',
  'pick-hobby',
  'pick-shopping',
  'spend-exercise',
  'spend-cafe',
  'paw-cat', // 2026-12-29 사용자 결정 ‘강아지 발자국 대신 냥이 발자국으로’
  'baby',
  'graduation-cap',
] as const;
export type CareArtKey = (typeof CARE_ART_KEYS)[number];

/** 경조사 이름 칩(care_day.kind) → 기본 그림 키. 칩에 없는 종류와 직접 정하기는 gift */
const CARE_ART_DEFAULT: Record<string, CareArtKey> = {
  birthday: 'cake',
  anniversary: 'diamond',
  dating_anniversary: 'heart',
  // 2026-12-29: 명절·어버이날 그림을 일상 그림으로 바꾸면서 기본값은 모두 선물로
  seollal: 'gift',
  chuseok: 'gift',
  parents_day: 'gift',
  event: 'gift',
  custom: 'gift',
};

export const isCareArtKey = (k: string | null | undefined): k is CareArtKey =>
  !!k && (CARE_ART_KEYS as readonly string[]).includes(k);

/** 이름 칩 kind의 기본 그림 키(DB 기존 행 채우기와 같은 표, supabase/migrations 20261229090000) */
export const careArtDefault = (kind: string): CareArtKey => CARE_ART_DEFAULT[kind] ?? 'gift';

/** 경조사 한 건의 그림 키: 저장한 키가 12개 안이면 그것, 아니면(null, 모르는 값) 종류 기본값 */
export const careArtKey = (c: { kind: string; art_key?: string | null }): CareArtKey =>
  isCareArtKey(c.art_key) ? c.art_key : careArtDefault(c.kind);

/** 금융 일정 종류별 고정 그림 키. 월급날 확인 목록 안내·자동으로 나가는 날·공휴일은 그림 없음
 * (2026-12-17 저축·투자 기한 일정 'deadline'은 없앰) */
const MONEY_ART: Partial<Record<MoneyKind, string>> = {
  payday: 'wallet',
  maturity: 'vault',
  goal: 'flag-pennant',
}; // note(사용할 곳 메모 receipt)는 2026-12-30 W-14와 함께 없앰
export const moneyArtKey = (kind: MoneyKind): string | null => MONEY_ART[kind] ?? null;
/** 고정 3개(Illustrations.md 10번 13~15, 2026-12-30 receipt 뺌) */
export const MONEY_ART_KEYS = ['wallet', 'vault', 'flag-pennant'] as const;

/** 달 머리 아래 요약 줄의 재료(“경조사 3개(85만 원 예상)”, “금융 일정 4개”) */
export interface MonthSummary {
  kind: 'care' | 'money';
  count: number;
  /** 경조사 금액 메모 합(원). 금액 메모가 하나도 없으면 null */
  budget: number | null;
}

/**
 * 요약 줄: 보기 필터가 ‘금융 일정’이면 금융 일정 수, 아니면 그 달 경조사 수와 금액 메모 합.
 * 0개면 null(줄 없음). 금액 메모가 없으면 budget null(“경조사 3개”만)
 */
export function monthSummary(o: {
  filter: 'all' | 'care' | 'money';
  cares: readonly { budget: number }[];
  moneyCount: number;
}): MonthSummary | null {
  if (o.filter === 'money') {
    return o.moneyCount > 0 ? { kind: 'money', count: o.moneyCount, budget: null } : null;
  }
  if (!o.cares.length) return null;
  const sum = o.cares.reduce((a, c) => a + Math.max(0, c.budget), 0);
  return { kind: 'care', count: o.cares.length, budget: sum > 0 ? sum : null };
}

/** 칸 숫자 모양: 일정 있는 날 event(굵은 ink), 지난 날 past(stone), 그 밖 plain(slate). 공휴일·오늘·고른 날은 화면이 겹쳐 씀 */
export type DayTone = 'event' | 'past' | 'plain';
export function dayTone(date: string, today: string, eventCount: number): DayTone {
  if (eventCount > 0) return 'event';
  return date < today ? 'past' : 'plain';
}

/** 칸 그림과 ‘+n’: 첫 일정 그림 하나, 나머지 개수. 첫 일정 그림이 없으면 둘 다 없음 */
export function dayArt<T>(arts: readonly (T | null)[]): { first: T; more: number } | null {
  const first = arts[0];
  if (arts.length === 0 || first === null || first === undefined) return null;
  return { first, more: arts.length - 1 };
}

/** 한 주로 접었을 때 보이는 줄: 고른 날이 든 주(7칸 단위 줄 번호). 못 찾으면 0 */
export function weekIndexOf(dates: readonly string[], selected: string): number {
  const i = dates.indexOf(selected);
  return i < 0 ? 0 : Math.floor(i / 7);
}

/**
 * 공휴일 이름별 그림(2026-12-28 사용자 결정 ‘공휴일에는 어울리는 아이콘들 각각, 크리스마스면 트리 이런 식으로’).
 * 이름에 이 말이 들어가면 그 그림을 쓴다(먼저 맞는 것 하나). 아무것도 맞지 않으면 기본 `holiday`
 */
const HOLIDAY_ART: readonly (readonly [string, string])[] = [
  ['성탄', 'holiday-christmas'],
  ['크리스마스', 'holiday-christmas'],
  ['어린이', 'holiday-children'], // 색종이 바람개비(2026-12-29: 풍선이 잘 안 보여 바꿈)
  ['근로자', 'holiday-labor'], // 노란 안전모
  ['노동절', 'holiday-labor'],
  ['부처님', 'holiday-buddha'],
  ['석가', 'holiday-buddha'],
  // 2026-12-28 사용자 결정 ‘공휴일마다 이모지 다 다르게(대체공휴일만 같게), 공휴일 특성 반영’
  ['삼일', 'holiday-national'], // 태극기
  ['3·1', 'holiday-national'],
  ['제헌', 'holiday-national'],
  ['광복', 'holiday-liberation'], // 무궁화
  ['개천', 'holiday-gaecheon'], // 돌 제단
  ['한글', 'holiday-hangeul'], // 훈민정음 책
  ['현충', 'holiday-memorial'], // 추모 초
  ['신정', 'holiday-newyear'], // 해돋이
  ['새해', 'holiday-newyear'],
  ['1월 1일', 'holiday-newyear'],
  // 기념일(2026-12-29, 쉬지 않는 날): 어버이날은 카네이션 — 일정 고르기 목록에서는 뺐지만 그림 파일은 그대로 쓴다
  ['어버이', 'flower-tulip'],
  ['스승', 'graduation-cap'],
  ['부부의', 'heart'],
  ['성년', 'cake'],
  ['설', 'holiday-seol'],
  ['추석', 'holiday-chuseok'],
];
/** 그 공휴일에 어울리는 그림 키(없으면 공통 `holiday`) */
export function holidayArtKey(name: string): string {
  const k = HOLIDAY_ART.find(([word]) => name.includes(word));
  return k ? k[1] : 'holiday';
}

/** 연휴 그림 키 2개(2026-11-26): 연휴의 모든 날 칸에 같은 그림. 파일이 없으면 안 그림 */
export const HOLIDAY_ART_KEYS = ['holiday-seol', 'holiday-chuseok'] as const;
export type HolidayStreakKind = 'seol' | 'chuseok';
const STREAK_ART: Record<HolidayStreakKind, (typeof HOLIDAY_ART_KEYS)[number]> = {
  seol: 'holiday-seol',
  chuseok: 'holiday-chuseok',
};
const STREAK_NAME: Record<HolidayStreakKind, string> = { seol: '설', chuseok: '추석' };

/** 설날·추석 날짜를 포함해 이어진 공휴일 한 덩어리(대체공휴일 포함) */
export interface HolidayStreak {
  kind: HolidayStreakKind;
  /** 첫 날, 끝 날(YYYY-MM-DD) */
  start: string;
  end: string;
}

/**
 * 연휴 찾기: 공휴일 날짜를 이어진 덩어리로 묶고, 이름에 ‘설날’ 또는 ‘추석’이 든 날이 있는 덩어리만 연휴.
 * (주말은 공휴일 표에 연휴로 들어 있어야 이어짐. 설날과 추석이 한 덩어리로 이어지는 일은 없음)
 */
export function holidayStreaks(
  holidays: readonly { date: string; name: string }[],
): HolidayStreak[] {
  const sorted = [...holidays].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out: HolidayStreak[] = [];
  let group: { date: string; name: string }[] = [];
  const flush = () => {
    if (!group.length) return;
    const kind: HolidayStreakKind | null = group.some((h) => h.name.includes('설날'))
      ? 'seol'
      : group.some((h) => h.name.includes('추석'))
        ? 'chuseok'
        : null;
    const first = group[0];
    const last = group[group.length - 1];
    if (kind && first && last) out.push({ kind, start: first.date, end: last.date });
    group = [];
  };
  for (const h of sorted) {
    const last = group[group.length - 1];
    if (last && last.date === h.date) {
      group.push(h);
      continue;
    }
    if (last && addDays(last.date, 1) !== h.date) flush();
    group.push(h);
  }
  flush();
  return out;
}

/** 그 날이 든 연휴(없으면 null) */
export const streakOn = (streaks: readonly HolidayStreak[], date: string): HolidayStreak | null =>
  streaks.find((s) => date >= s.start && date <= s.end) ?? null;

/** 연휴 그림 키(칸 첫 그림) */
export const holidayStreakArtKey = (k: HolidayStreakKind) => STREAK_ART[k];

/** 그 달에 하루라도 걸린 연휴 */
export const streaksInMonth = (streaks: readonly HolidayStreak[], y: number, m: number) => {
  const ym = `${y}-${String(m).padStart(2, '0')}`;
  return streaks.filter((s) => s.start.slice(0, 7) <= ym && ym <= s.end.slice(0, 7));
};

/** 연휴 기간 글자: “6~9일”, 달을 넘으면 “9월 30일~10월 2일” */
export function streakSpan(s: HolidayStreak): string {
  const [, sm, sd] = s.start.split('-').map(Number) as [number, number, number];
  const [, em, ed] = s.end.split('-').map(Number) as [number, number, number];
  return sm === em ? `${sd}~${ed}일` : `${sm}월 ${sd}일~${em}월 ${ed}일`;
}

/** 요약 줄 맨 앞 글자: “설 연휴 6~9일”, 달을 넘으면 “추석 연휴 9월 30일~10월 2일” */
export const streakLabel = (s: HolidayStreak): string =>
  `${STREAK_NAME[s.kind]} 연휴 ${streakSpan(s)}`;

/** 칸 그림 목록 앞에 연휴 그림을 붙임(그 날의 첫 그림이 연휴 그림, 나머지는 “+n”) */
export const withStreakArt = <T>(arts: readonly (T | null)[], streakArt: T | null): (T | null)[] =>
  streakArt === null ? [...arts] : [streakArt, ...arts];

/** 연휴 이름(“설”, “추석”): 다가오는 일정 줄 “설 연휴”의 재료 */
export const streakName = (k: HolidayStreakKind): string => STREAK_NAME[k];

/** 공휴일 이름과 경조사 이름이 같은지(“설날” = “설날”, 공휴일 이름 뒤 괄호는 뺌) */
export const sameHolidayName = (care: string, holiday: string) =>
  care.trim() === holiday.replace(/\(.*\)$/, '').trim();

/** 캘린더에 보이는 공휴일·기념일 한 건(api `holiday` 표의 date·name·kind) */
export interface ScheduleHoliday {
  date: string;
  name: string;
  /** 'anniversary'면 쉬지 않는 기념일(2026-12-29) */
  kind?: string | null;
}
/** 경조사 한 건에서 일정 줄이 읽는 것 */
export interface ScheduleCare {
  name: string;
  kind: string;
  art_key?: string | null;
}

/**
 * 캘린더 일정 한 줄의 재료. **달력 칸·그 날 시트·다가오는 일정이 같은 종류 집합**을 쓴다
 * (2026-12-31 사용자 결정 “캘린더에서 보이는 공휴일 등 모든 일정들이 ‘다가오는 일정’에 같이 보이는 게 좋을듯”).
 * 종류: 공휴일·기념일(holiday), 연휴 한 덩어리(streak, 다가오는 일정에서만 첫날 한 줄로 묶음), 경조사(care), 금융 일정(money, 월 수입날)
 */
export type ScheduleItem<C extends ScheduleCare> =
  | { kind: 'holiday'; date: string; holiday: ScheduleHoliday; streak: HolidayStreak | null }
  | { kind: 'streak'; date: string; end: string; streak: HolidayStreak }
  | { kind: 'care'; date: string; care: C }
  | { kind: 'money'; date: string; money: MoneyDate };

/** 같은 날 안 순서: 공휴일·연휴 → 경조사 → 금융 일정(그 날 시트와 같은 차례) */
const SCHEDULE_ORDER: Record<ScheduleItem<ScheduleCare>['kind'], number> = {
  holiday: 0,
  streak: 0,
  care: 1,
  money: 2,
};

/**
 * from~to(둘 다 포함) 사이의 캘린더 일정을 날짜순 한 목록으로.
 * - 확인 목록 안내(review)는 2026-12-28에 없애 넣지 않는다
 * - 같은 날 같은 이름 경조사가 있으면 그 공휴일 줄은 숨긴다(경조사 줄이 같은 말을 함, 2026-11-24 구역 4)
 * - `groupStreaks`면 설·추석 연휴에 든 공휴일은 날마다 줄을 두지 않고 **연휴 한 줄**(from 안에서 첫날, 끝날은 `end`)로 묶는다
 *   — 달력 칸의 ‘연휴 그림 + +n’과 같은 묶음. 그 날 시트(하루)는 묶지 않고 날마다 공휴일 줄(연휴 정보는 `streak`)
 * - `streaks`를 넘기지 않으면 `holidays` 전체에서 찾는다(범위 밖 날짜도 넘겨야 연휴가 이어진다)
 */
export function scheduleItems<C extends ScheduleCare>(o: {
  from: string;
  to: string;
  cares: readonly { date: string; care: C }[];
  money: readonly MoneyDate[];
  holidays: readonly ScheduleHoliday[];
  streaks?: readonly HolidayStreak[];
  groupStreaks?: boolean;
}): ScheduleItem<C>[] {
  const inRange = (d: string) => d >= o.from && d <= o.to;
  const streaks = o.streaks ?? holidayStreaks(o.holidays);
  const out: ScheduleItem<C>[] = [];
  const seenStreak = new Set<string>();
  for (const h of o.holidays) {
    if (!inRange(h.date)) continue;
    const streak = streakOn(streaks, h.date);
    if (o.groupStreaks && streak) {
      if (seenStreak.has(streak.start)) continue;
      seenStreak.add(streak.start);
      out.push({
        kind: 'streak',
        date: streak.start > o.from ? streak.start : o.from,
        end: streak.end,
        streak,
      });
      continue;
    }
    if (o.cares.some((c) => c.date === h.date && sameHolidayName(c.care.name, h.name))) continue;
    out.push({ kind: 'holiday', date: h.date, holiday: h, streak });
  }
  for (const c of o.cares)
    if (inRange(c.date)) out.push({ kind: 'care', date: c.date, care: c.care });
  for (const m of o.money)
    if (m.kind !== 'review' && inRange(m.date)) out.push({ kind: 'money', date: m.date, money: m });
  return out
    .map((item, i) => ({ item, i }))
    .sort(
      (a, b) =>
        a.item.date.localeCompare(b.item.date) ||
        SCHEDULE_ORDER[a.item.kind] - SCHEDULE_ORDER[b.item.kind] ||
        a.i - b.i,
    )
    .map((x) => x.item);
}

/** 일정 줄 앞 그림 키(그림 키 표 한 곳): 연휴·연휴에 든 공휴일은 연휴 그림, 공휴일은 이름에 맞는 그림, 경조사·금융 일정은 제 표. 파일이 없으면 화면이 안 그림 */
export function scheduleArtKey<C extends ScheduleCare>(item: ScheduleItem<C>): string | null {
  switch (item.kind) {
    case 'streak':
      return holidayStreakArtKey(item.streak.kind);
    case 'holiday':
      return item.streak ? holidayStreakArtKey(item.streak.kind) : holidayArtKey(item.holiday.name);
    case 'care':
      return careArtKey(item.care);
    case 'money':
      return moneyArtKey(item.money.kind);
  }
}
