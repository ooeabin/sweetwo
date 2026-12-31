import { addDays } from '../date';
import { baseDateIn, type BaseDay } from '../onboarding/cycle';
import { payLineMine } from './line-owner';
import { inReviewWindow } from './review-window';

// 월급날 확인 v2.2(docs/spec/07 2·3·4·7장, ADR 0009 결정 2·3·3-1). 서버 마이그레이션 20261201090000_v22_check_loop
// 계약과 같은 결과: late_check_until, make_checklist(checklist_from 소급 없음), confirm_payday 권한.
// 2026-12-02부터 ‘자동 줄’은 없음: 확인 목록의 모든 줄을 사람이 확인한다.

const pad = (n: number) => String(n).padStart(2, '0');
const ymdOf = (d: string) => ({ y: Number(d.slice(0, 4)), m: Number(d.slice(5, 7)) });
const shiftMonth = (y: number, m: number, n: number) => {
  const t = y * 12 + (m - 1) + n;
  return { y: Math.floor(t / 12), m: (t % 12) + 1 };
};
/** 날짜 + n달(Postgres `date + interval 'n month'`처럼 그 달에 없는 날이면 말일) */
export function addMonthsToDate(d: string, n: number): string {
  const { y, m } = ymdOf(d);
  const t = shiftMonth(y, m, n);
  const day = Number(d.slice(8, 10));
  return baseDateIn(t.y, t.m, day);
}
/** 서버 cycle_date(day, y, m): 1~31(31 = 말일), 그 달에 없는 날이면 말일 */
const cycleDate = (day: number, y: number, m: number) => baseDateIn(y, m, day >= 31 ? 'last' : day);
/** BaseDay('last' 또는 1~31) → 서버 smallint(말일 = 31) */
export const baseDayNumber = (b: BaseDay): number => (b === 'last' ? 31 : b);

/** 오늘이 든 사이클(서버 make_checklist): 이번 달 기준일이 오늘보다 뒤면 지난달 기준일부터, 끝 = 다음 기준일 전날 */
export function cycleOf(today: string, base: BaseDay): { start: string; end: string } {
  const day = baseDayNumber(base);
  const { y, m } = ymdOf(today);
  let s = cycleDate(day, y, m);
  if (s > today) {
    const p = shiftMonth(y, m, -1);
    s = cycleDate(day, p.y, p.m);
  }
  const n = shiftMonth(Number(s.slice(0, 4)), Number(s.slice(5, 7)), 1);
  return { start: s, end: addDays(cycleDate(day, n.y, n.m), -1) };
}

/**
 * 첫 확인 목록이 생기는 날(소급 없음, 07 3-1, 서버 계약 2): 월급 계획을 만든 날(checklist_from) 이후 처음 오는 기준일.
 * 만든 날이 기준일이면 그날. 날짜 없음(기준일 null)이면 없음
 */
export function firstChecklistStart(
  checklistFrom: string,
  base: BaseDay | null,
  shift: (d: string) => string = (d) => d,
): string | null {
  return firstChecklistDay(checklistFrom, base, shift)?.date ?? null;
}

/**
 * firstChecklistStart와 같은 계산에서 원래 기준일도 함께(O-55 “25일이 일요일이라 앞당겨 알려 드려요”, 2026-12-31).
 * base = 그 사이클의 원래 기준일(그 달에 없는 날이면 말일), date = 앞당긴 날(앞당기지 않으면 base와 같음)
 */
export function firstChecklistDay(
  checklistFrom: string,
  base: BaseDay | null,
  shift: (d: string) => string = (d) => d,
): { base: string; date: string } | null {
  if (base === null) return null;
  const day = baseDayNumber(base);
  const { y, m } = ymdOf(checklistFrom);
  // shift = 월급날 앞당기기(07 1장, 서버 shifted_cycle_date와 같음, 2026-11-14 R3). 앞당긴 날로 비교
  for (const k of [0, 1, 2]) {
    const n = shiftMonth(y, m, k);
    const b = cycleDate(day, n.y, n.m);
    const d = shift(b);
    if (d >= checklistFrom) return { base: b, date: d };
  }
  return null;
}

/**
 * 늦은 확인 마지막 날(서버 late_check_until, 07 4장): 지난 사이클 목록은 그다음 사이클이 끝날 때까지.
 * 다음 사이클 시작 = 끝 + 1일, 그 끝 = 그다음 기준일 전날. 기준일이 없으면(날짜 없음으로 바꿈) 다음 시작 + 1달 − 1일
 */
export function lateCheckUntil(
  cycleEnd: string,
  base: BaseDay | null,
  shift: (d: string) => string = (d) => d,
): string {
  const next = addDays(cycleEnd, 1);
  if (base === null) return addDays(addMonthsToDate(next, 1), -1);
  // 다음 사이클 시작(next)은 앞당겨 그 전 달일 수 있음: 그다음 사이클은 next + 1달의 달, 그 날이 next 이하면 한 달 더
  let { y, m } = ymdOf(addMonthsToDate(next, 1));
  let d = shift(cycleDate(baseDayNumber(base), y, m));
  if (d <= next) {
    ({ y, m } = shiftMonth(y, m, 1));
    d = shift(cycleDate(baseDayNumber(base), y, m));
  }
  return addDays(d, -1);
}

/** 오늘 늦은 확인을 받을 수 있나: 사이클이 끝났고 늦은 확인 마지막 날 안 */
export const canLateCheck = (
  today: string,
  cycleEnd: string,
  base: BaseDay | null,
  shift?: (d: string) => string,
) => today > cycleEnd && today <= lateCheckUntil(cycleEnd, base, shift);

export interface ConfirmLine {
  state: string;
  kind?: string;
  user_id?: string | null;
}

/**
 * 2026-12-02 사용자 결정: ‘자동 줄’(은행에서 자동으로 보내요 → 나가는 날 앱이 자동 확인)을 없앰.
 * 앱은 돈을 옮기지 않는데 자동 확인은 ‘돈이 나갔다’고 단정하는 것이라(자동이체는 실패할 수 있음)
 * 체크리스트에 ‘내가 확인한 것’과 ‘앱이 대신 체크한 것’이 섞였음. 이제 모든 줄이 손 줄이다.
 */
/** 남은 줄 수(wait) */
export const manualLeft = (lines: readonly ConfirmLine[]) =>
  lines.filter((l) => l.state === 'wait').length;
/** 줄 수 */
export const manualCount = (lines: readonly ConfirmLine[]) => lines.length;

/** 확인 끝(07 7장): 줄이 모두 체크 또는 건너뜀. 줄이 없으면 처음부터 끝 */
export const isConfirmed = (lines: readonly ConfirmLine[]) => manualLeft(lines) === 0;

/** 확인 끝 문장 종류(07 7장): 모두 체크면 'all'(“…계획대로 됐어요”), 건너뜀이 섞이면 'mixed'. 끝나지 않았으면 null */
export function confirmFinish(lines: readonly ConfirmLine[]): 'all' | 'mixed' | null {
  if (lines.some((l) => l.state === 'wait')) return null;
  return lines.some((l) => l.state !== 'checked') ? 'mixed' : 'all';
}

/** 월급 전 확인이 열리는가(07 4장): 기간(다음 기준일 3일 전 ~ 끝) 안 + 손 줄이 남음. 자동 줄만 남으면 없음 */
export const reviewDue = (today: string, cycleEnd: string, lines: readonly ConfirmLine[]) =>
  inReviewWindow(today, cycleEnd) && manualLeft(lines) > 0;

/**
 * 이 사람이 확인할 수 있는 손 줄인가 = 서버 pay_line_mine(core line-owner payLineMine, 2026-11-30 ADR 0011):
 * 옛 각자 목록(ownerId 있음)은 그 주인만, 공동 목록은 줄 주인이 없거나(‘같이’) 나인 줄. 관리하는 사람 예외는 없앰
 */
export function lineIsMine(l: ConfirmLine, o: { ownerId: string | null; meId: string }): boolean {
  return payLineMine(l, o.ownerId, o.meId);
}

/** “모두 계획대로 됐어요”(confirm_payday)가 체크할 줄: 남은 줄 중 내가 확인할 수 있는 것(lineIsMine) */
export function confirmableLines<T extends ConfirmLine>(
  lines: readonly T[],
  o: { ownerId: string | null; meId: string },
): T[] {
  return lines.filter((l) => l.state === 'wait' && lineIsMine(l, o));
}

/** 확인 목록 이름 날짜(07 1장 ‘{월} {일}일 월급’): 사이클 시작일의 월·일 */
export const checklistMonthDay = (cycleStart: string) => ({
  month: Number(cycleStart.slice(5, 7)),
  day: Number(cycleStart.slice(8, 10)),
});

/** 테스트·표시용: 'YYYY-MM-DD'를 만듦 */
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
