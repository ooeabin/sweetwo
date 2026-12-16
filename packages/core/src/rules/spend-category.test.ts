import { expect, it } from 'vitest';
import { groupSpendLines, SPEND_CATEGORIES, spendCategoryOf } from './spend-category';

it('지출 묶음 code: 서버 check 제약과 같은 11개(2026-12-02 ‘대분류 한 줄’로 합친 다섯 + 옛 값 여섯)', () => {
  expect(SPEND_CATEGORIES).toEqual([
    'living',
    'housing',
    'transport',
    'family',
    'finance',
    'telecom',
    'subscription',
    'car',
    'insurance',
    'loan',
    'relation',
  ]);
});

it('줄의 묶음: 직접 추가 줄은 저장된 값, 그 밖은 없음(2026-11-28 생활비 기본 줄 없음)', () => {
  expect(spendCategoryOf({ kind: 'custom', category: 'living' })).toBe('living');
  expect(spendCategoryOf({ kind: 'living', category: null })).toBeNull();
  expect(spendCategoryOf({ kind: 'custom', category: 'housing' })).toBe('housing');
  expect(spendCategoryOf({ kind: 'custom', category: null })).toBeNull();
  expect(spendCategoryOf({ kind: 'custom', category: 'snack' })).toBeNull();
  expect(spendCategoryOf({ kind: 'fixed', category: 'housing' })).toBeNull();
  expect(spendCategoryOf({ kind: 'allowance' })).toBeNull();
});

// 2026-12-16 사용자 결정 “주거 생활비 등 대분류끼리도 순서 바꿀 수 있으면 좋을 듯”:
// 묶음 차례는 SPEND_CATEGORIES 고정 차례가 아니라 **그 묶음 첫 줄이 나온 차례**다(줄 차례에서 바로 나온다)
it('W-01 묶기: 묶음은 첫 줄이 나온 차례, 줄 순서 그대로, 묶음 없는 줄은 맨 아래', () => {
  const lines = [
    { id: 'a', kind: 'custom', category: 'housing' },
    { id: 'b', kind: 'fixed', category: null },
    { id: 'c', kind: 'custom', category: 'living' },
    { id: 'd', kind: 'custom', category: 'living' },
    { id: 'e', kind: 'custom', category: null },
  ];
  const g = groupSpendLines(lines);
  expect(g.groups.map((x) => [x.category, x.lines.map((l) => l.id)])).toEqual([
    ['housing', ['a']],
    ['living', ['c', 'd']],
  ]);
  expect(g.rest.map((l) => l.id)).toEqual(['b', 'e']);
});

it('묶음 줄을 통째로 앞으로 옮기면 묶음 차례도 따라 바뀐다(순서 바꾸기)', () => {
  const after = [
    { id: 'c', kind: 'custom', category: 'living' },
    { id: 'd', kind: 'custom', category: 'living' },
    { id: 'a', kind: 'custom', category: 'housing' },
  ];
  expect(groupSpendLines(after).groups.map((x) => x.category)).toEqual(['living', 'housing']);
});
