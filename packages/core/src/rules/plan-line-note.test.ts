import { describe, expect, it } from 'vitest';
import { autoShort, joinLineNote, savingLineNote } from './plan-line-note';

const won = (n: number) => (n % 10_000 === 0 ? `${n / 10_000}만 원` : `${n}원`);
describe('W-01 저축·투자 줄 보조 줄(2026-12-17 모은 금액 한 줄)', () => {
  it('모은 금액이 있으면 “모은 금액 220만 원”, 0원이면 줄 없음', () => {
    expect(savingLineNote({ saved: 2_200_000 }, won)).toBe('모은 금액 220만 원');
    expect(savingLineNote({ saved: 0 }, won)).toBeUndefined();
  });
  it('자동 정보를 맨 앞에 둠: “25일 자동, 모은 금액 …”, 없으면 나머지만, 둘 다 없으면 undefined', () => {
    expect(joinLineNote(autoShort('25일'), ['모은 금액 220만 원'])).toBe(
      '25일 자동, 모은 금액 220만 원',
    );
    expect(joinLineNote(autoShort('월급날'), [undefined])).toBe('월급날 자동');
    expect(joinLineNote(undefined, ['모은 금액 220만 원'])).toBe('모은 금액 220만 원');
    expect(joinLineNote(undefined, [undefined])).toBeUndefined();
  });
});
