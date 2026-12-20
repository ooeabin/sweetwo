import { AssetRowSchema, PartnerAssetSumSchema } from '@sweetwo/core';
import { describe, expect, it } from 'vitest';
import {
  assetGroupOf,
  assetGroupPath,
  assetGroupSummaries,
  assetSideOf,
  assetSidePath,
} from './groups';

const row = (id: string, side: 'asset' | 'debt', grp: string, amount: number, visibility = 'all') =>
  AssetRowSchema.parse({
    id,
    side,
    grp,
    kind: 'other',
    name: id,
    amount,
    owner: 'person',
    owner_user_id: 'u-me',
    visibility,
  });

describe('자산 관리 한 장 목록 종류별 합계(23 F-01, 2026-11-30)', () => {
  const items = [
    row('통장', 'asset', 'cash', 3_000_000),
    row('비상금', 'asset', 'cash', 1_000_000, 'private'), // 내 ‘숨기기’도 내 합계에 더함(H3)
    row('집', 'asset', 'real_estate', 180_000_000),
    row('전세 대출', 'debt', 'housing_loan', 120_000_000),
  ];
  const sums = [
    PartnerAssetSumSchema.parse({
      side: 'asset',
      grp: 'invest',
      n: 2,
      total: 4_400_000,
      principal_total: 4_000_000,
    }),
    PartnerAssetSumSchema.parse({
      side: 'asset',
      grp: 'cash',
      n: 1,
      total: 500_000,
      principal_total: 500_000,
    }),
  ];

  it('묶음 순서 그대로, 빈 종류는 빼고 파트너 ‘총액만’ 합계를 더함', () => {
    const g = assetGroupSummaries(items, sums, 'asset');
    expect(g.map((x) => [x.key, x.total, x.count])).toEqual([
      ['cash', 4_500_000, 3],
      ['invest', 4_400_000, 2],
      ['real_estate', 180_000_000, 1],
    ]);
  });

  it('부채 쪽은 부채만', () => {
    const g = assetGroupSummaries(items, sums, 'debt');
    expect(g.map((x) => [x.key, x.total, x.count])).toEqual([['housing_loan', 120_000_000, 1]]);
  });

  it('아무것도 없으면 빈 목록', () => {
    expect(assetGroupSummaries([], [], 'debt')).toEqual([]);
  });

  it('종류 주소: 모르는 값이면 null(F-01로 넘김)', () => {
    expect(assetGroupPath('cash')).toBe('/assets/items?grp=cash');
    expect(assetGroupOf('cash')).toMatchObject({ side: 'asset', name: '현금성' });
    expect(assetGroupOf('credit')).toMatchObject({ side: 'debt', name: '신용' });
    expect(assetGroupOf('nope')).toBeNull();
    expect(assetGroupOf(null)).toBeNull();
  });

  it('폴더(side) 주소: 자산·부채만, 모르는 값이면 null(F-01로 넘김)', () => {
    expect(assetSidePath('asset')).toBe('/assets/items?side=asset');
    expect(assetSidePath('debt')).toBe('/assets/items?side=debt');
    expect(assetSideOf('asset')).toBe('asset');
    expect(assetSideOf('debt')).toBe('debt');
    expect(assetSideOf('cash')).toBeNull();
    expect(assetSideOf(null)).toBeNull();
  });
});
