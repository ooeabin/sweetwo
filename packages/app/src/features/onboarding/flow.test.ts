import { describe, expect, it } from 'vitest';
import {
  current,
  isAhead,
  nextOf,
  passed,
  prevOf,
  progressOf,
  screens,
  type FlowState,
} from './flow';

// 온보딩 화면 순서(16·17 v3, 2026-11-30: O-30계 없앰, O-12 두 사람 날짜. 이어하기는 가장 멀리 간 화면)
const st = (
  o: { me?: Record<string, unknown>; space?: Record<string, unknown> } = {},
): FlowState => ({
  me: (o.me ?? null) as FlowState['me'],
  space: (o.space ?? null) as FlowState['space'],
});

describe('screens', () => {
  it('처음: O-03 → O-11 → O-12(사이를 아직 안 골랐으면 연애를 시작한 날) → O-31 → O-32 → O-55에서 끝(2026-12-10 O-60 없앰)', () => {
    expect(screens(st())).toEqual(['o-03', 'o-11', 'o-12', 'o-31', 'o-32', 'o-55']);
  });
  it('날짜는 한 번만(2026-12-10): 결혼했어요·준비 중이면 O-12b만, 연애 중이면 O-12만', () => {
    const married = screens(st({ space: { marriage_status: 'married' } }));
    expect(married.slice(1, 4)).toEqual(['o-11', 'o-12b', 'o-31']);
    expect(married).not.toContain('o-12');
    const engaged = screens(st({ space: { marriage_status: 'engaged' } }));
    expect(engaged).toContain('o-12b');
    expect(engaged).not.toContain('o-12');
    const dating = screens(st({ space: { marriage_status: 'dating' } }));
    expect(dating).toContain('o-12');
    expect(dating).not.toContain('o-12b');
  });
  it('월급 없음(0원)이면 O-32 없이 O-55', () => {
    const l = screens(st({ me: { monthly_income: 0 } }));
    expect(l).not.toContain('o-32');
    expect(nextOf('o-31', l)).toBe('o-55');
  });
  it('연결 해제 뒤: O-31부터(이름·두 사람 사이 건너뜀, 보통은 서버가 만든 혼자 계획으로 홈)', () => {
    expect(screens(st({ space: { unlinked_from: 'x' } }))[0]).toBe('o-31');
  });
});

describe('앞뒤', () => {
  const list = screens(st());
  it('첫 화면 O-03만 뒤로 없음(마지막 O-55는 뒤로 있음)', () => {
    expect(prevOf('o-03', list)).toBeUndefined();
    expect(prevOf('o-55', list)).toBe('o-32');
  });
  it('O-31 뒤로는 O-12(연애 중) / O-12b(결혼했어요·준비 중)', () => {
    expect(prevOf('o-31', list)).toBe('o-12');
    expect(prevOf('o-31', screens(st({ space: { marriage_status: 'married' } })))).toBe('o-12b');
  });
  it('진행 막대: 질문 다섯(O-03~O-32)만 세고 O-55에는 막대 없음(2026-12-10)', () => {
    expect(progressOf('o-03', list)?.steps).toEqual({ total: 5, done: 1 });
    expect(progressOf('o-32', list)?.steps).toEqual({ total: 5, done: 5 });
    expect(progressOf('o-32', list)?.fill).toBe(100);
    expect(progressOf('o-55', list)).toBeUndefined();
  });
});

describe('이어하기 기록', () => {
  it('가장 멀리 간 화면만(S2-23)', () => {
    expect(isAhead('o-31', 'O-11')).toBe(true);
    expect(isAhead('o-11', 'O-31')).toBe(false);
    expect(isAhead('o-03', null)).toBe(true);
    expect(isAhead('o-31', 'P-03')).toBe(false);
    expect(isAhead('o-32', 'O-30B')).toBe(true);
  });
  it('뺀 화면은 옮김(O-06·O-07은 2026-11-13 O-11로, O-30계는 2026-11-30 O-31로)', () => {
    expect(current('O-10')).toBe('o-03');
    expect(current('O-06')).toBe('o-11');
    expect(current('O-07')).toBe('o-11');
    expect(current('O-12')).toBe('o-12'); // 2026-11-30 두 사람 날짜로 다시 씀
    expect(current('O-13')).toBe('o-31');
    expect(current('O-50')).toBe('o-31');
    expect(current('O-60')).toBe('o-55'); // 2026-12-10 준비 끝 없앰
    expect(current('O-23-1')).toBe('o-31');
    expect(current('O-30')).toBe('o-31');
    expect(current('O-30B')).toBe('o-31');
    expect(current('O-30C')).toBe('o-31');
    expect(isAhead('o-32', 'O-13')).toBe(true);
  });
  it('지나간 화면만 고른 값을 보여 줌(미리 고른 값 없음)', () => {
    expect(passed('o-11', 'O-11')).toBe(false);
    expect(passed('o-11', 'O-12')).toBe(true);
    expect(passed('o-11', null)).toBe(false);
  });
});
