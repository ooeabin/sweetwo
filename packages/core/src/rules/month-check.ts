import { daysBetween } from '../date';
import { confirmFinish, type ConfirmLine } from './pay-confirm';

// W-02 이번 달 월급 체크 새 구조(docs/spec/20-salary-plan.md W-02, 2026-11-19 사용자 결정): 계획 합 큰 금액, 보조 한 줄,
// 필터 칩 개수, 한 목록 정렬, 다 확인 상태(제목, 저축·투자 합).

export interface CheckLineLike extends ConfirmLine {
  sort?: number;
  planned?: number;
  actual?: number | null;
}

/** 큰 금액 = 이번 사이클 계획 합(손 줄 + 자동 줄, 건너뛴 줄도 계획 금액 그대로) */
export const plannedSum = (lines: readonly CheckLineLike[]) =>
  lines.reduce((s, l) => s + (l.planned ?? 0), 0);

/** 칩 숫자: 전체 / 남음(대기) / 완료(체크 + 건너뜀). checked·skipped는 글자용(건너뜀은 ‘확인’ 개수에 안 넣음, 2026-11-19) */
export function chipCounts(lines: readonly ConfirmLine[]) {
  const left = lines.filter((l) => l.state === 'wait').length;
  const skipped = lines.filter((l) => l.state === 'skipped').length;
  return {
    all: lines.length,
    left,
    done: lines.length - left,
    skipped,
    checked: lines.length - left - skipped,
  };
}

export type CheckChip = 'all' | 'left' | 'done';

/**
 * 홈 H-15 ‘수입 체크’로 들어왔을 때 첫 누구 몫 칩(20 W-02 ‘포스트잇 체크리스트’, 2026-12-30 UX 검수):
 * 내 이름 칩에 보이는 남은 줄(user_id === 나)이 0개이고 남은 줄이 하나라도 있으면 'together'(두 사람), 아니면 'me'.
 * 주인 없는 예전 ‘같이’ 줄(user_id null)은 홈 H-15 ‘남음’에는 세지만(lineIsMine) W-02 내 이름 칩에는 안 보이고
 * ‘두 사람’에만 보이므로(lineOwnerSide) 내 칩 판정에서 뺀다 — 안 그러면 빈 목록이 열린다(2026-12-30 실제 재현)
 */
export function homeEntryOwner(
  lines: readonly { state: string; user_id?: string | null }[],
  meId: string,
): 'me' | 'together' {
  const waiting = lines.filter((l) => l.state === 'wait');
  const mineShown = waiting.some((l) => l.user_id === meId);
  return !mineShown && waiting.length > 0 ? 'together' : 'me';
}

/**
 * 한 목록 정렬(2026-12-04 ‘핀에 꽂힌 체크리스트’): 종이에 적어 둔 목록이라 확인해도 줄이 자리를 옮기지 않는다.
 * 늘 템플릿 순서(sort) 그대로(sort가 없으면 들어온 순서)이고, 칩이 ‘남음’이면 대기 줄만, ‘완료’면 확인·건너뛴 줄만.
 * (예전 `splitCheckLines`는 남은 줄을 위로 올렸는데, 종이에서는 줄이 뛰어 어디를 체크했는지 놓쳤다)
 */
export function checkLinesFor<T extends CheckLineLike>(
  lines: readonly T[],
  chip: CheckChip = 'all',
): T[] {
  const ordered = lines
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.sort ?? 0) - (b.l.sort ?? 0) || a.i - b.i)
    .map((x) => x.l);
  if (chip === 'left') return ordered.filter((l) => l.state === 'wait');
  if (chip === 'done') return ordered.filter((l) => l.state !== 'wait');
  return ordered;
}

/**
 * 보조 한 줄(큰 금액 아래): 월급날 전은 “D-6, 5개”(당일 이하는 “D-day, 5개”), 그 뒤는 “5개 중 2개 확인”(지난 달 읽기 전용도 같음).
 * 확인 개수에는 건너뛴 줄을 넣지 않고, 건너뜀이 있으면 “, 1개 건너뜀”을 붙임(2026-11-19)
 */
export function heroMeta(
  o:
    | { preview: { today: string; payday: string; count: number } }
    | { lines: readonly ConfirmLine[] },
): string {
  if ('preview' in o) {
    const days = daysBetween(o.preview.today, o.preview.payday);
    return `${days > 0 ? `D-${days}` : 'D-day'}, ${o.preview.count}개`;
  }
  const c = chipCounts(o.lines);
  return `${c.all}개 중 ${c.checked}개 확인${c.skipped > 0 ? `, ${c.skipped}개 건너뜀` : ''}`;
}

/**
 * 다 확인 상태에서 접힌 줄 글자(2026-11-19): 건너뜀이 없으면 “5개 모두 확인했어요”(자동 줄이 남았으면 “5개 확인했어요”),
 * 있으면 “5개 확인, 1개 건너뜀”
 */
export function foldText(lines: readonly ConfirmLine[]): string {
  const c = chipCounts(lines);
  if (c.skipped > 0) return `${c.checked}개 확인, ${c.skipped}개 건너뜀`;
  return c.left === 0 ? `${c.all}개 모두 확인했어요` : `${c.checked}개 확인했어요`;
}

/**
 * 다 확인 상태(손 줄을 모두 체크 또는 건너뜀, 07 7장): 손 줄을 모두 계획대로 했으면 'all'(“이번 달도 계획대로!”),
 * 건너뜀이나 다른 금액이 섞였으면 'mixed'(“이번 달 확인 끝”). 아직이면 null.
 * 줄이 하나도 없으면 null(아무것도 안 한 첫날에 축하 화면이 뜨지 않게).
 * 2026-12-02 ‘자동 줄’을 없애면서 손 줄/자동 줄 구분도 사라짐 — 모든 줄이 사람이 확인하는 줄
 */
export function doneState(lines: readonly CheckLineLike[]): 'all' | 'mixed' | null {
  if (lines.length === 0) return null;
  const f = confirmFinish(lines);
  if (!f) return null;
  const changed = lines.some(
    (l) => l.state === 'checked' && l.actual != null && l.actual !== l.planned,
  );
  return f === 'all' && !changed ? 'all' : 'mixed';
}

/** 이번 사이클에 확인한 저축·투자 합(다른 금액이면 그 금액, 건너뜀은 0). 0이면 알약을 숨김 */
export const savedSum = (lines: readonly (CheckLineLike & { kind?: string })[]) =>
  lines
    .filter((l) => l.kind === 'saving' && l.state === 'checked')
    .reduce((s, l) => s + (l.actual ?? l.planned ?? 0), 0);
