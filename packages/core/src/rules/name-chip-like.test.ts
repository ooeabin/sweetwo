import { expect, it } from 'vitest';
import { nameChipLike } from './name-chip-like';
import { savingKindByName, type SavingChip } from './next-saving';

it('비슷한 이름(2026-12-09): 한 글자 칩은 띄어쓰기 낱말로만', () => {
  expect(nameChipLike('금 투자', '금')).toBe(true);
  expect(nameChipLike('금', '금')).toBe(true);
  expect(nameChipLike(' 금 ', '금')).toBe(true);
  expect(nameChipLike('비상금', '금')).toBe(false);
  expect(nameChipLike('여행 자금', '금')).toBe(false);
  expect(nameChipLike('제주 여행', '금')).toBe(false);
});

it('비슷한 이름: 친 글자가 칩 안에 있거나, 두 글자 이상 칩이 이름 안에 있음', () => {
  expect(nameChipLike('적', '적금')).toBe(true);
  expect(nameChipLike('금', '연금')).toBe(true);
  expect(nameChipLike('연금 저축', '연금')).toBe(true);
  expect(nameChipLike('여행비', '여행')).toBe(true);
  expect(nameChipLike('비상금', '적금')).toBe(false);
  expect(nameChipLike('', '적금')).toBe(false);
});

it('칩 이름과 완전히 같은 직접 이름(2026-12-09): 앞뒤 공백 빼고 같을 때만', () => {
  const names = {
    lump: '목돈',
    installment: '적금',
    invest: '투자',
    stock: '주식',
    gold: '금',
    pension: '연금',
  } satisfies Record<SavingChip, string>;
  expect(savingKindByName('적금', names)).toBe('installment');
  expect(savingKindByName('  금 ', names)).toBe('gold');
  expect(savingKindByName('적금 통장', names)).toBeNull();
  expect(savingKindByName('비상금', names)).toBeNull();
  expect(savingKindByName('', names)).toBeNull();
});
