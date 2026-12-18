import { expect, it } from 'vitest';
import { ASSET_ART, ASSET_ART_KEYS, assetArtKey, assetChipGroupArt } from './asset-art';
import { ASSET_CHIP_GROUPS } from './asset-chips';
import { assetGroupsOf } from './asset';

it('자산·부채 대분류 그림(2026-12-18): 칩 표 묶음 14개마다 하나, 겹치지 않음', () => {
  expect(ASSET_ART_KEYS).toHaveLength(14);
  expect(new Set(ASSET_ART_KEYS).size).toBe(14);
  for (const g of ASSET_CHIP_GROUPS) {
    const art = assetChipGroupArt(g.key);
    expect(art).toBeDefined();
    expect(art?.startsWith(g.side === 'debt' ? 'debt-' : 'asset-')).toBe(true);
  }
  expect(Object.keys(ASSET_ART).sort()).toEqual(ASSET_CHIP_GROUPS.map((g) => g.key).sort());
  expect(assetChipGroupArt('toString')).toBeUndefined();
});

it('저장 묶음·종류 → 대분류 그림: 기타 안 자동차는 차, 개인 간은 부채 기타', () => {
  expect(assetArtKey({ side: 'asset', grp: 'cash', kind: 'bank' })).toBe('asset-cash');
  expect(assetArtKey({ side: 'asset', grp: 'etc', kind: 'car' })).toBe('asset-car');
  expect(assetArtKey({ side: 'asset', grp: 'etc', kind: 'lent' })).toBe('asset-etc');
  expect(assetArtKey({ side: 'asset', grp: 'etc' })).toBe('asset-etc');
  expect(assetArtKey({ side: 'debt', grp: 'personal', kind: 'family_loan' })).toBe('debt-etc');
  expect(assetArtKey({ side: 'debt', grp: 'other_loan' })).toBe('debt-etc');
  expect(assetArtKey({ side: 'debt', grp: 'housing_loan' })).toBe('debt-house');
  // 모르는 묶음은 그쪽 ‘기타’
  expect(assetArtKey({ side: 'asset', grp: 'unknown' })).toBe('asset-etc');
  expect(assetArtKey({ side: 'debt', grp: 'unknown' })).toBe('debt-etc');
  // 저장 묶음 14개 모두 그쪽 그림
  for (const side of ['asset', 'debt'] as const)
    for (const g of assetGroupsOf(side))
      expect(
        assetArtKey({ side, grp: g.key }).startsWith(side === 'debt' ? 'debt-' : 'asset-'),
      ).toBe(true);
});
