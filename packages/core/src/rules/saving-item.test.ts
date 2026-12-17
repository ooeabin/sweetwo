import { describe, expect, it } from 'vitest';
import { savedFromLines, savedTotal, savingItemInput, savingMonthGain, savingState } from './saving-item';

// 기획서 예시(06 4장, 20 W-11): 찬우 저금 항목 내 집 마련(매달 95만), 오늘 2026년 10월.
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 진행률·기한·월 필요액·예상 달성·늦어짐·남은 금액·
// 달성 축하 문장 검사는 그 기능과 함께 없앴다
const line = (state: string, planned: number, actual: number | null = null, goal_id = 'h') => ({
  goal_id,
  kind: 'saving',
  state,
  planned,
  actual,
});

describe('모은 금액(06 4장)', () => {
  it('10월 95만 체크, 11월 다른 금액 60만, 12월 못 함 → 155만', () => {
    expect(
      savedFromLines('h', [
        line('checked', 950_000),
        line('checked', 950_000, 600_000),
        line('skipped', 950_000),
      ]),
    ).toBe(1_550_000);
  });
  it('시작할 때 모은 금액 2,000만 + 95만 체크 = 2,095만(2026-11-09)', () =>
    expect(savedFromLines('h', [line('checked', 950_000)], 20_000_000)).toBe(20_950_000));
  it('체크 안 한 줄과 다른 항목 줄은 더하지 않음', () => {
    expect(savedFromLines('h', [line('wait', 950_000), line('checked', 300_000, null, 's')])).toBe(
      0,
    );
  });
});

describe('그만 모음(20)', () => {
  it('상태는 모으는 중과 그만 모음 둘뿐(2026-12-17 달성 없앰)', () => {
    expect(savingState({ closed_at: null })).toBe('saving');
    expect(savingState({ closed_at: '2026-11-01' })).toBe('closed');
  });
});

describe('저금 항목 추가 입력(W-11)', () => {
  const ok = { name: '내 집 마련', monthly: 950_000 };
  it('예시는 통과', () => expect(savingItemInput().safeParse(ok).success).toBe(true));
  it('매달 금액은 1만 원 단위', () =>
    expect(savingItemInput().safeParse({ ...ok, monthly: 955_000 }).success).toBe(false));
  it('이름은 20자까지', () =>
    expect(savingItemInput().safeParse({ ...ok, name: '가'.repeat(21) }).success).toBe(false));
});

describe('v2.2 모은 금액(06 4-1)', () => {
  const MAN = 10_000;
  it('06 4-2 예(2026-11-13): 2,095만 + 넣기 200만 − 냈어요 250만 = 2,045만 → 잔액 맞추기 −15만 = 2,030만', () => {
    const lines = [
      { goal_id: 'h', kind: 'saving', state: 'checked', planned: 95 * MAN, actual: null },
      { goal_id: 'h', kind: 'saving', state: 'skipped', planned: 95 * MAN, actual: null },
    ];
    const moves = [
      {
        goal_id: 'h',
        kind: 'in' as const,
        amount: 200 * MAN,
        reason_code: 'custom',
        money_in_id: 'm',
      },
      { goal_id: 'h', kind: 'out' as const, amount: 250 * MAN, reason_code: 'note_paid' },
      // 옛 넣기(reason_code 없음)와 지운 움직임은 셈하지 않음
      { goal_id: 'h', kind: 'in' as const, amount: 999 * MAN, reason_code: null },
      { goal_id: 'h', kind: 'in' as const, amount: 999 * MAN, reason_code: 'fix', deleted_at: 'x' },
    ];
    expect(savedTotal('h', { start: 2_000 * MAN, lines, moves })).toBe(2_045 * MAN);
    expect(
      savedTotal('h', {
        start: 2_000 * MAN,
        lines,
        moves: [
          ...moves,
          { goal_id: 'h', kind: 'out', amount: 15 * MAN, reason_code: 'reconcile' },
        ],
      }),
    ).toBe(2_030 * MAN);
  });

  it('월급 자동 수입 기록(07 4장, 2026-11-20)은 모은 금액·이번 달 +에 안 들어감: 입력이 goal_move뿐이고 배정 없는 수입(money_in)은 움직임이 없음', () => {
    const lines = [
      { goal_id: 'h', kind: 'saving', state: 'checked', planned: 95 * MAN, actual: null },
    ];
    // 월급 350만 원이 payday_auto 수입으로 들어가도(저축·투자 배정 goal_move 없음) 모은 금액은 저금 줄 합 그대로
    const autoIncome = { id: 'in-1', amount: 350 * MAN, kind: 'salary', source: 'payday_auto' };
    expect(autoIncome.amount).toBeGreaterThan(0);
    expect(savedTotal('h', { start: 2_000 * MAN, lines, moves: [] })).toBe(2_095 * MAN);
    expect(savingMonthGain(['h'], { lines, moves: [], from: '2026-11-01', to: '2026-11-30' })).toBe(
      95 * MAN,
    );
    // 나눠 넣어야(money_in_id가 있는 움직임) 모은 금액이 늘어남
    const put = {
      goal_id: 'h',
      kind: 'in' as const,
      amount: 50 * MAN,
      reason_code: 'custom',
      money_in_id: 'in-1',
    };
    expect(savedTotal('h', { start: 2_000 * MAN, lines, moves: [put] })).toBe(2_145 * MAN);
  });

  it('이번 달 +(06 5-6): 확인·자동·수입 입력하기만, 바로잡기 빼고', () => {
    const lines = [
      { goal_id: 'h', kind: 'saving', state: 'checked', planned: 95 * MAN, actual: 90 * MAN },
      { goal_id: 'x', kind: 'saving', state: 'checked', planned: 10 * MAN, actual: null },
    ];
    const moves = [
      {
        goal_id: 'h',
        kind: 'in' as const,
        amount: 100 * MAN,
        reason_code: 'custom',
        money_in_id: 'm',
        on: '2026-11-03',
      },
      {
        goal_id: 'h',
        kind: 'in' as const,
        amount: 30 * MAN,
        reason_code: 'auto',
        on: '2026-11-01',
      },
      { goal_id: 'h', kind: 'in' as const, amount: 50 * MAN, reason_code: 'fix', on: '2026-11-03' },
      {
        goal_id: 'h',
        kind: 'in' as const,
        amount: 70 * MAN,
        reason_code: 'auto',
        on: '2026-10-31',
      },
    ];
    expect(savingMonthGain(['h'], { lines, moves, from: '2026-11-01', to: '2026-11-30' })).toBe(
      220 * MAN,
    );
  });
});
