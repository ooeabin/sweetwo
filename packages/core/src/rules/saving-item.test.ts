import { describe, expect, it } from 'vitest';
import { savingItemInput, savingState } from './saving-item';

// 저금 항목(20 W-11). 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액(그리고 모은 금액) 개념 없애기’:
// 저축·투자는 이름 + 매달 모을 금액뿐이라 모은 금액·진행·달성 셈은 모두 없앴다.
describe('그만 모음(20)', () => {
  it('상태는 모으는 중과 그만 모음 둘뿐', () => {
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
