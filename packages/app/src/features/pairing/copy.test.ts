import { describe, expect, it } from 'vitest';
import { copy } from './copy';

describe('P-09 안내(18 ‘P-09 v3’, 2026-11-30)', () => {
  it('상대와 같이 모으는 공동 저금 이름, 호칭이 없으면 ‘파트너와’', () => {
    expect(copy.savedHelp('찬우', '결혼 비용')).toBe(
      '찬우님과 같이 모으는 ‘결혼 비용’에 더해서 둘이 모은 금액을 바로 보여 드려요',
    );
    expect(copy.savedHelp('', '여행')).toBe(
      '파트너와 같이 모으는 ‘여행’에 더해서 둘이 모은 금액을 바로 보여 드려요',
    );
  });
});
