import { expect, it } from 'vitest';
import { INCOME_ART, INCOME_ART_KEYS, incomeArtKey } from './income-art';

it('수입 칩 그림 키(2026-12-14): 칩 7개마다 하나, 모두 income- 키, 겹치지 않음', () => {
  expect(Object.keys(INCOME_ART)).toHaveLength(7);
  expect(new Set(INCOME_ART_KEYS).size).toBe(7);
  for (const k of INCOME_ART_KEYS) expect(k).toMatch(/^income-[a-z]+(-[a-z]+)*$/);
  expect(incomeArtKey('salary')).toBe('income-salary');
  // 같은 종류 work라도 칩마다 다른 그림
  expect(incomeArtKey('freelance')).toBe('income-freelance');
  expect(incomeArtKey('side_job')).toBe('income-side-job');
  // 표에 없는 key와 객체 기본 속성은 그림 없음
  expect(incomeArtKey('work')).toBeUndefined();
  expect(incomeArtKey('toString')).toBeUndefined();
});
