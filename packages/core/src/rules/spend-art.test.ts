import { expect, it } from 'vitest';
import { SPEND_ART, SPEND_ART_KEYS, spendArtKey } from './spend-art';

it('지출 칩 그림 키(2026-12-14): 칩 53개마다 하나, 모두 spend- 키, 겹치지 않음', () => {
  expect(Object.keys(SPEND_ART)).toHaveLength(53);
  expect(new Set(SPEND_ART_KEYS).size).toBe(53);
  for (const k of SPEND_ART_KEYS) expect(k).toMatch(/^spend-[a-z]+(-[a-z]+)*$/);
  expect(spendArtKey('food')).toBe('spend-food');
  expect(spendArtKey('subscription')).toBe('spend-ott');
  expect(spendArtKey('loan')).toBe('spend-mortgage');
  // 표에 없는 code와 객체 기본 속성은 그림 없음
  expect(spendArtKey('custom')).toBeUndefined();
  expect(spendArtKey('toString')).toBeUndefined();
});
