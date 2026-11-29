import { describe, expect, it } from 'vitest';
import { assetGroup } from './asset';
import {
  ASSET_CHIP_GROUPS,
  ASSET_CHIP_TOP,
  assetChip,
  assetChips,
  assetChipsOf,
} from './asset-chips';

describe('자산·부채 칩 표 하나(23 ‘자산·부채 칩 표’, 2026-11-29)', () => {
  it('칩마다 묶음·세부 종류가 자산 종류 표에 있고 쪽이 맞음', () => {
    for (const c of assetChips) {
      const g = assetGroup(c.grp);
      expect(g?.side).toBe(c.side);
      expect(g?.kinds.map((k) => k.key)).toContain(c.kind);
    }
  });
  it('칩 이름은 한 가지만(‘A·B’ 없음), 묶음 제목은 한 단어, key·이름은 겹치지 않음', () => {
    for (const c of assetChips) expect(c.name).not.toMatch(/[·/]/);
    for (const g of ASSET_CHIP_GROUPS) expect(g.title).not.toMatch(/[·\s]/);
    expect(new Set(assetChips.map((c) => c.key)).size).toBe(assetChips.length);
    expect(new Set(assetChips.map((c) => c.name)).size).toBe(assetChips.length);
    for (const g of ASSET_CHIP_GROUPS) for (const c of g.chips) expect(c.side).toBe(g.side);
  });
  it('맨 위 ‘자주 쓰는 것’은 쪽마다 6개, 나머지 묶음에서는 빠짐', () => {
    const asset = assetChipsOf('asset');
    expect(asset.top.map((c) => c.name)).toEqual([
      '통장',
      '적금',
      '예금',
      '주식',
      '전세 보증금',
      '자동차',
    ]);
    expect(assetChipsOf('debt').top.map((c) => c.name)).toEqual([
      '신용대출',
      '주택담보대출',
      '전세 대출',
      '학자금 대출',
      '카드 할부',
      '마이너스통장',
    ]);
    for (const side of ['asset', 'debt'] as const) {
      const { top, groups } = assetChipsOf(side);
      expect(top).toHaveLength(ASSET_CHIP_TOP[side].length);
      const rest = groups.flatMap((g) => g.chips);
      expect(rest.some((c) => ASSET_CHIP_TOP[side].includes(c.key))).toBe(false);
      expect(groups.every((g) => g.chips.length > 0)).toBe(true);
      // 맨 위 + 묶음 = 그 쪽 칩 전부
      expect(top.length + rest.length).toBe(assetChips.filter((c) => c.side === side).length);
    }
    // 자동차만 있는 ‘차’ 묶음은 맨 위로 올라가서 안 보임
    expect(assetChipsOf('asset').groups.map((g) => g.title)).not.toContain('차');
  });
  it('?chip= 키로 찾음(F-04a ‘통장 추가하기’ = bank)', () => {
    expect(assetChip('bank')).toMatchObject({ name: '통장', grp: 'cash', kind: 'bank' });
    expect(assetChip('nope')).toBeUndefined();
    expect(assetChip(null)).toBeUndefined();
  });
});
