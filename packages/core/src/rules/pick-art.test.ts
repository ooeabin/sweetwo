import { describe, expect, it } from 'vitest';
import {
  PICK_ART_DEFAULT,
  PICK_ART_KEYS,
  PICK_ART_KEYWORDS,
  pickArtKey,
  pickArtOf,
  pickArtSet,
  suggestPickArt,
} from './pick-art';
import { SAVING_ART_KEYS } from './next-saving';
import { SPEND_ART_KEYS } from './spend-art';

// 2026-12-18 사용자 결정 ‘직접 정하기 아이콘’(docs/spec/20 W-11·W-01e)
describe('직접 정하기 아이콘 표', () => {
  it('16개, 모두 pick- 키, 겹치지 않고 칩 그림 표(spend-·saving-)와 따로', () => {
    expect(PICK_ART_KEYS).toHaveLength(16);
    expect(new Set(PICK_ART_KEYS).size).toBe(16);
    for (const k of PICK_ART_KEYS) expect(k).toMatch(/^pick-[a-z]+$/);
    for (const k of [...SAVING_ART_KEYS, ...SPEND_ART_KEYS])
      expect(PICK_ART_KEYS as readonly string[]).not.toContain(k);
  });
  it('세트마다 12개(공유 8 + 전용 4, 3×4), 기본값은 맨 앞, 공유 8개는 두 세트에 다 있음', () => {
    const sv = pickArtSet('saving');
    const sp = pickArtSet('spend');
    expect(sv).toHaveLength(12);
    expect(sp).toHaveLength(12);
    expect(new Set(sv).size).toBe(12);
    expect(new Set(sp).size).toBe(12);
    // 2026-12-28 사용자 결정 “디폴트로 선택돼 있는 아이콘을 맨 앞으로”
    expect(sv[0]).toBe(PICK_ART_DEFAULT);
    expect(sp[0]).toBe(PICK_ART_DEFAULT);
    expect(sv.filter((k) => sp.includes(k))).toHaveLength(8);
    expect(sv).toEqual(
      expect.arrayContaining(['pick-wedding', 'pick-emergency', 'pick-home', 'pick-goal']),
    );
    expect(sp).toEqual(
      expect.arrayContaining(['pick-shopping', 'pick-game', 'pick-donation', 'pick-etc']),
    );
    expect(sv).not.toContain('pick-shopping');
    expect(sp).not.toContain('pick-wedding');
  });
  it('키 검사: 목록 밖 값 거부, 세트 밖 값은 그 세트에서 없음', () => {
    expect(pickArtKey.safeParse('pick-travel').success).toBe(true);
    expect(pickArtKey.safeParse('saving-custom').success).toBe(false);
    expect(pickArtKey.safeParse('').success).toBe(false);
    expect(pickArtOf('saving', 'pick-wedding')).toBe('pick-wedding');
    expect(pickArtOf('spend', 'pick-wedding')).toBeUndefined();
    expect(pickArtOf('spend', 'spend-food')).toBeUndefined();
    expect(pickArtOf('saving', null)).toBeUndefined();
  });
});

describe('이름으로 미리 골라 주기', () => {
  it.each([
    ['제주도', 'saving', 'pick-travel'],
    ['여름 여행', 'saving', 'pick-travel'],
    ['해외', 'spend', 'pick-travel'],
    ['결혼', 'saving', 'pick-wedding'],
    ['비상금', 'saving', 'pick-emergency'],
    ['집', 'saving', 'pick-home'],
    ['내집 마련', 'saving', 'pick-home'],
    ['동호회', 'spend', 'pick-gathering'],
    ['가족 모임', 'saving', 'pick-gathering'],
    ['캠핑', 'spend', 'pick-camping'],
    ['기부', 'spend', 'pick-donation'],
    ['게임', 'spend', 'pick-game'],
    ['쇼핑', 'spend', 'pick-shopping'],
    ['공연', 'spend', 'pick-culture'],
    ['콘서트', 'saving', 'pick-culture'],
    ['엄마 생일', 'saving', 'pick-anniversary'],
    ['결혼기념일', 'saving', 'pick-anniversary'], // 긴 키워드가 이김
    ['선물', 'spend', 'pick-celebrate'],
    ['사진', 'spend', 'pick-hobby'],
    ['취미', 'saving', 'pick-hobby'],
    ['올해 목표', 'saving', 'pick-goal'],
  ] as const)('%s(%s) → %s', (name, set, key) => {
    expect(suggestPickArt(set, name)).toBe(key);
  });
  it('세트에 없는 키는 추천하지 않고 기본값', () => {
    expect(suggestPickArt('spend', '결혼')).toBe(PICK_ART_DEFAULT);
    expect(suggestPickArt('spend', '비상금')).toBe(PICK_ART_DEFAULT);
    expect(suggestPickArt('saving', '쇼핑')).toBe(PICK_ART_DEFAULT);
    expect(suggestPickArt('saving', '게임')).toBe(PICK_ART_DEFAULT);
  });
  it('맞는 키워드가 없으면 기본값', () => {
    expect(suggestPickArt('saving', '노트북')).toBe(PICK_ART_DEFAULT);
    expect(suggestPickArt('spend', '')).toBe(PICK_ART_DEFAULT);
  });
  it('키워드 표의 키는 모두 아이콘 목록 안', () => {
    for (const [, k] of PICK_ART_KEYWORDS) expect(PICK_ART_KEYS).toContain(k);
  });
});
