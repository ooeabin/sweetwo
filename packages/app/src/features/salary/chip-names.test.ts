import { INCOME_ART, PICK_ART_KEYS, pickArtSet, SPEND_ART } from '@sweetwo/core';
import { describe, expect, it } from 'vitest';
import { copy } from './copy';

// 칩 이름은 한 가지만(2026-11-27·29 사용자 결정, CLAUDE.md ‘칩 이름’)
describe('칩 이름 한 가지만', () => {
  it('W-20 입금 칩: ‘프리랜스’ ‘부업’ 둘 다 work, 가운데 점 없음', () => {
    // 2026-12-14 사용자 결정 ‘월급 → 월 수입’: 첫 칩 이름만 바뀌고 저장하는 kind는 그대로 salary
    expect(copy.moneyInChips.map((c) => c.name)).toEqual([
      '월 수입',
      '상여',
      '가족이 보태 줬어요',
      '프리랜스',
      '부업',
      '환급',
      '직접 정하기', // 2026-12-17 사용자 결정: 누르면 이름 시트
    ]);
    expect(copy.moneyInChips.filter((c) => c.kind === 'work').map((c) => c.key)).toEqual([
      'freelance',
      'side_job',
    ]);
    for (const c of copy.moneyInChips) expect(c.name).not.toContain('·');
  });
  it('W-01e 지출 칩: 가운데 점 없음, 예전 이름은 같은 칩 code로', () => {
    const all = copy.spendChipGroups.flatMap((g) => [...g.chips]);
    for (const c of all) expect(c.name).not.toContain('·');
    expect(all.find((c) => c.code === 'car_loan')?.name).toBe('자동차 할부');
    expect(all.find((c) => c.code === 'jeonse_interest')?.name).toBe('전세 대출 이자');
    for (const [old, code] of Object.entries(copy.spendChipAliases)) {
      expect(all.some((c) => c.code === code && c.name !== old)).toBe(true);
    }
  });
  it('W-01e 지출 칩 53개 모두 그림 키가 있고, 그림 표에 남는 code가 없음(core SPEND_ART)', () => {
    const codes = copy.spendChipGroups.flatMap((g) => g.chips.map((c) => c.code));
    expect(codes).toHaveLength(53);
    expect([...codes].sort()).toEqual(Object.keys(SPEND_ART).sort());
  });
  it('W-20 수입 칩 7개 모두 그림 키가 있고, 그림 표에 남는 key가 없음(core INCOME_ART)', () => {
    const keys = copy.moneyInChips.map((c) => c.key);
    expect(keys).toHaveLength(7);
    expect([...keys].sort()).toEqual(Object.keys(INCOME_ART).sort());
  });
  it('이름을 입력하는 끝 칩은 ‘직접 정하기’', () => {
    expect(copy.savingEmptyCustom).toBe('직접 정하기');
    expect(copy.moneyInKinds.etc).toBe('직접 정하기');
  });
  it('직접 정하기 아이콘 16개 모두 이름표가 있고, 세트마다 이름표가 겹치지 않음(2026-12-18)', () => {
    expect(Object.keys(copy.pickArtLabels).sort()).toEqual([...PICK_ART_KEYS].sort());
    for (const set of ['saving', 'spend'] as const) {
      const labels = pickArtSet(set).map((k) => copy.pickArtLabels[k]);
      expect(new Set(labels).size).toBe(12);
    }
    expect(copy.pickArtLabels['pick-default']).toBe('그 밖');
  });
});
