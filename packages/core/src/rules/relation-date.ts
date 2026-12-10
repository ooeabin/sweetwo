import { addDays, daysBetween } from '../date';
import { normalizeMarriage, type MarriageStatus } from './next-saving';

// 두 사람 날짜(2026-11-30 사용자 결정, 같은 날 수정): O-12·O-12b, S-11h, 홈 머리 D-day가 같이 쓰는 규칙 한 곳.
// docs/spec/16 O-12·O-12b, 25 S-11h, 19 홈 머리 ‘D-day 한 줄’. 날짜는 KST 'YYYY-MM-DD'.
// 온보딩에서 날짜는 한 번만 묻는다(2026-12-10 사용자 결정): 연애 중 → 연애를 시작한 날(O-12, 꼭 입력),
// 결혼했어요 → 결혼한 날, 결혼 준비 중 → 결혼식(O-12b, 건너뛸 수 있음).
// 설정 S-11h에는 모든 사이에서 두 날짜 줄이 다 보여 나중에 넣을 수 있다.

/** 어떤 날짜를 묻나: 연애를 시작한 날(오늘까지) / 결혼한 날(오늘까지) / 결혼식(내일부터) */
export type RelationDateAsk = 'dating_start' | 'wedding_done' | 'wedding_planned';

/** O-11 다음에 묻는 결혼 날짜(O-12b). 결혼했어요 = 결혼한 날, 결혼 준비 중 = 결혼식, 그 밖은 없음(그때는 O-12 연애를 시작한 날) */
export function relationWeddingAsk(
  m: MarriageStatus | null | undefined,
): 'wedding_done' | 'wedding_planned' | null {
  const r = normalizeMarriage(m);
  return r === 'married' ? 'wedding_done' : r === 'engaged' ? 'wedding_planned' : null;
}

/** 고를 수 있는 날짜 범위: 결혼식은 내일부터 5년 뒤 해까지, 나머지는 1950년부터 오늘까지 */
export function relationDateRange(ask: RelationDateAsk, today: string) {
  const y = Number(today.slice(0, 4));
  return ask === 'wedding_planned'
    ? { min: addDays(today, 1), max: `${y + 5}-12-31`, initial: addDays(today, 1) }
    : { min: '1950-01-01', max: today, initial: today };
}

/** 범위 밖이면 'future_only'(결혼식인데 오늘이나 지난 날) / 'past_only'(지나간 날인데 내일 이후) */
export function relationDateError(
  ask: RelationDateAsk,
  date: string,
  today: string,
): 'future_only' | 'past_only' | null {
  if (ask === 'wedding_planned') return date <= today ? 'future_only' : null;
  return date > today ? 'past_only' : null;
}

/** 저장할 값. 결혼 날짜 null = ‘나중에 입력할게요’·‘아직 안 정했어요’(예전 예정 연·월도 지움) */
export function relationDatePatch(ask: RelationDateAsk, date: string | null) {
  return ask === 'dating_start'
    ? { dating_start_date: date }
    : { wedding_date: date, wedding_month: null, wedding_date_estimated: false };
}

/**
 * 홈 머리 D-day 한 줄(19 홈 머리, 2026-11-30 사용자 수정): 모든 사이에서 연애를 시작한 날 기준 D+n 하나(그날 = D+1).
 * 연애를 시작한 날이 없거나 아직 오지 않았으면 null(워드마크 그대로). 결혼한 날·결혼식은 캘린더 기념일로만
 */
export function relationDday(
  s: { dating_start_date: string | null | undefined },
  today: string,
): number | null {
  if (!s.dating_start_date || s.dating_start_date > today) return null;
  return daysBetween(s.dating_start_date, today) + 1;
}
