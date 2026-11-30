import { addDays, daysBetween } from '../date';
import { normalizeMarriage, type MarriageStatus } from './next-saving';

// 두 사람 날짜(2026-11-30 사용자 결정): O-12 날짜 질문, S-11h, 홈 머리 D-day가 같이 쓰는 규칙 한 곳.
// docs/spec/16 O-12, 25 S-11h, 19 홈 머리 ‘D-day 한 줄’. 날짜는 KST 'YYYY-MM-DD'.

/** 어떤 날짜를 묻나: 결혼한 날(오늘까지) / 결혼식(내일부터) / 연애를 시작한 날(오늘까지) */
export type RelationDateAsk = 'wedding_done' | 'wedding_planned' | 'dating_start';

/**
 * 두 사람 사이 → 묻는 날짜. 결혼했어요 = 결혼한 날, 결혼 준비 중이에요 = 결혼식(‘아직 안 정했어요’면 연애를 시작한 날),
 * 연애 중이에요(옛 같이 살아요·아직 안 정했어요 포함) = 연애를 시작한 날
 */
export function relationDateAsk(
  m: MarriageStatus | null | undefined,
  weddingUndecided = false,
): RelationDateAsk {
  const r = normalizeMarriage(m);
  if (r === 'married') return 'wedding_done';
  if (r === 'engaged' && !weddingUndecided) return 'wedding_planned';
  return 'dating_start';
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

/**
 * 저장할 값: 묻는 날짜 하나만 남기고 다른 날짜는 지움(답이 바뀌면 자동 기념일도 서버가 정리).
 * date null = ‘나중에 입력할게요’
 */
export function relationDatePatch(ask: RelationDateAsk, date: string | null) {
  return ask === 'dating_start'
    ? {
        wedding_date: null,
        wedding_month: null,
        wedding_date_estimated: false,
        dating_start_date: date,
      }
    : {
        wedding_date: date,
        wedding_month: null,
        wedding_date_estimated: false,
        dating_start_date: null,
      };
}

export interface RelationDates {
  marriage_status: MarriageStatus | null | undefined;
  wedding_date: string | null | undefined;
  dating_start_date: string | null | undefined;
}

/**
 * 홈 머리 D-day 한 줄(19 홈 머리, 2026-11-30). null이면 워드마크 그대로. 보이는 글은 ‘D+n’ / ‘D-n’ / ‘D-Day’ + 앞 그림,
 * 화면 읽기는 뜻 문장(앱 copy).
 * - 결혼했어요 + 결혼한 날: D+n, n = 결혼한 지 n일째(결혼한 날 = D+1)
 * - 결혼 준비 중 + 결혼식(오늘 이후): D-n(n = 남은 날), 당일 D-Day(days 0)
 * - 결혼 준비 중 날짜 없음(또는 결혼식이 지남)·연애 중 + 연애를 시작한 날: D+n(시작한 날 = D+1)
 * - 미래 날짜(시작 전)는 없음
 */
export type RelationDday =
  | { kind: 'married'; days: number }
  | { kind: 'wedding'; days: number }
  | { kind: 'dating'; days: number };

export function relationDday(s: RelationDates, today: string): RelationDday | null {
  const r = normalizeMarriage(s.marriage_status);
  if (r === 'married') {
    if (!s.wedding_date || s.wedding_date > today) return null;
    return { kind: 'married', days: daysBetween(s.wedding_date, today) + 1 };
  }
  if (r === 'engaged' && s.wedding_date && s.wedding_date >= today)
    return { kind: 'wedding', days: daysBetween(today, s.wedding_date) };
  if (!s.dating_start_date || s.dating_start_date > today) return null;
  return { kind: 'dating', days: daysBetween(s.dating_start_date, today) + 1 };
}
