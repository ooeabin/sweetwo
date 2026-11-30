import { describe, expect, it } from 'vitest';
import {
  lineOwnerOk,
  lineOwnerSide,
  ownerChangeable,
  ownerChoiceShown,
  payLineMine,
  refillLocks,
  savingEditable,
  splitLineEditable,
} from './line-owner';

// 줄 주인 표(ADR 0011 결정 4). 같은 표를 pgTAP line_owner_table.test.sql이 서버 함수
// (line_owner_ok·allowance_editable·pay_line_mine·goal_editable)로 확인한다. 찬우 c, 예빈 y, 주인 없음 = 같이.
const C = '11111111-1111-1111-1111-111111111111';
const Y = '22222222-2222-2222-2222-222222222222';

/** [줄 주인, 보는 사람, 고칠 수 있음] */
const LINE_OWNER_TABLE: readonly [string | null, string, boolean][] = [
  [null, C, true],
  [null, Y, true],
  [C, C, true],
  [C, Y, false],
  [Y, Y, true],
  [Y, C, false],
];

/** [확인 목록 주인, 줄 주인, 보는 사람, 내가 확인함] */
const PAY_LINE_TABLE: readonly [string | null, string | null, string, boolean][] = [
  [null, null, C, true],
  [null, null, Y, true],
  [null, C, C, true],
  [null, C, Y, false],
  [C, null, C, true],
  [C, null, Y, false],
  [C, Y, Y, false],
  [Y, C, Y, true],
];

describe('줄 주인 표(서버 line_owner_ok·allowance_editable·goal_editable와 같음)', () => {
  it.each(LINE_OWNER_TABLE)('주인 %s, 보는 사람 %s → %s', (owner, me, ok) => {
    expect(lineOwnerOk(owner, me)).toBe(ok);
    expect(splitLineEditable({ user_id: owner }, me)).toBe(ok);
    expect(savingEditable({ owner_user_id: owner }, me)).toBe(ok);
  });
});

describe('월급날 확인 표(서버 pay_line_mine와 같음)', () => {
  it.each(PAY_LINE_TABLE)('목록 주인 %s, 줄 주인 %s, 보는 사람 %s → %s', (list, owner, me, ok) => {
    expect(payLineMine({ user_id: owner }, list, me)).toBe(ok);
  });
});

describe('누구 몫', () => {
  it('보는 사람 기준 같이 / 나 / 상대', () => {
    expect(lineOwnerSide(null, C)).toBe('together');
    expect(lineOwnerSide(C, C)).toBe('me');
    expect(lineOwnerSide(Y, C)).toBe('partner');
  });
  it('바꿀 수 있는 줄은 지출·저축·투자 줄(같이·내 것)만, 용돈은 못 바꿈', () => {
    expect(ownerChangeable({ kind: 'custom', user_id: null }, C)).toBe(true);
    expect(ownerChangeable({ kind: 'saving', user_id: C }, C)).toBe(true);
    expect(ownerChangeable({ kind: 'custom', user_id: Y }, C)).toBe(false);
    expect(ownerChangeable({ kind: 'allowance', user_id: C }, C)).toBe(false);
  });
  it('고르기는 연결된 두 사람만(미합류·혼자 쓰기·해제 대기는 숨김)', () => {
    expect(ownerChoiceShown('connected')).toBe(true);
    expect(ownerChoiceShown('not_joined')).toBe(false);
    expect(ownerChoiceShown('solo')).toBe(false);
    expect(ownerChoiceShown('unlink_pending')).toBe(false);
  });
});

describe('추천값 다시 채우기에서 그대로 둘 줄(refillLocks)', () => {
  it('남의 용돈·남의 몫 저금 줄만', () => {
    const r = refillLocks(
      [
        { kind: 'allowance', amount: 300_000, user_id: C },
        { kind: 'allowance', amount: 500_000, user_id: Y },
        { kind: 'saving', amount: 100_000, user_id: Y, goal_id: 'g1' },
        { kind: 'saving', amount: 200_000, user_id: null, goal_id: 'g2' },
        { kind: 'saving', amount: 50_000, user_id: C, goal_id: 'g3' },
        { kind: 'custom', amount: 70_000, user_id: Y },
      ],
      C,
    );
    expect(r).toEqual({ keep: { g1: 100_000 }, allowance: { [Y]: 500_000 } });
  });
});
