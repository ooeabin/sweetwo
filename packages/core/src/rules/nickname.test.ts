import { describe, expect, it } from 'vitest';
import { sameNickname } from './nickname';

describe('sameNickname(두 사람 이름이 같은지)', () => {
  it('앞뒤 공백과 가운데 공백, 영문 대소문자를 가리지 않는다', () => {
    expect(sameNickname('찬우', ' 찬우 ')).toBe(true);
    expect(sameNickname('우리 둘', '우리  둘')).toBe(true);
    expect(sameNickname('Chanwoo', 'chanwoo')).toBe(true);
  });
  it('다른 이름은 다르다', () => {
    expect(sameNickname('찬우', '예빈')).toBe(false);
    expect(sameNickname('찬우', '찬우맘')).toBe(false);
  });
  it('빈 이름은 비교하지 않는다(아직 안 정함)', () => {
    expect(sameNickname('', '')).toBe(false);
    expect(sameNickname(null, '찬우')).toBe(false);
    expect(sameNickname('찬우', undefined)).toBe(false);
  });
});
