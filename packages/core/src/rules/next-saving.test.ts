import { expect, it } from 'vitest';
import {
  deadlinePassed,
  normalizeMarriage,
  RELATIONS,
  nextSavingOptions,
  nextSavingReason,
  nextSavingTaskOpen,
  SAVING_ART,
  SAVING_ART_CUSTOM,
  SAVING_ART_KEYS,
  SAVING_KINDS,
  savingArtKey,
  savingArtLargeKey,
  savingKindByName,
  savingKinds,
  type SavingChip,
} from './next-saving';

it('이름 칩 표(19, 2026-12-09): 저축·투자 종류 6개만', () => {
  expect(savingKinds()).toEqual(['lump', 'installment', 'invest', 'stock', 'gold', 'pension']);
  expect(new Set(SAVING_KINDS).size).toBe(6);
});

it('두 사람 사이 3지선다(2026-11-30): 같이 살아요는 연애 중이에요로 봄', () => {
  expect(RELATIONS).toEqual(['married', 'engaged', 'dating']);
  expect(normalizeMarriage('living_together')).toBe('dating');
  expect(normalizeMarriage('married')).toBe('married');
  expect(normalizeMarriage('undecided')).toBe('undecided');
  expect(normalizeMarriage(null)).toBeNull();
});

// ‘여행’ 목표 금액 300만, 기한 2026년 12월, 모은 금액 200만
const trip = {
  status: 'active',
  closed_at: null,
  target_amount: 3_000_000,
  deadline: '2026-12',
  saved: 2_000_000,
};

it('기한 지남 = 기한 달 말일이 지났고 못 모음(06 5-5)', () => {
  expect(deadlinePassed(trip, '2026-12-31')).toBe(false);
  expect(deadlinePassed(trip, '2027-01-01')).toBe(true);
  expect(deadlinePassed({ ...trip, saved: 3_000_000 }, '2027-01-01')).toBe(false);
  expect(nextSavingReason(trip, '2027-01-01')).toBe('deadline');
  expect(nextSavingReason({ ...trip, status: 'achieved' }, '2026-11-01')).toBe('achieved');
  expect(nextSavingReason(trip, '2026-11-01')).toBeNull();
});

it('W-12b 선택지: 기한 지남이면 맨 위 기한 새로 정하기, 칩은 W-11과 같은 종류 6개', () => {
  expect(nextSavingOptions('deadline')).toEqual(['redeadline', ...savingKinds(), 'custom']);
  expect(nextSavingOptions('achieved')).toEqual([...savingKinds(), 'custom']);
});

it('다음 저금 띠(H-06 11번): 기한 다음 달 1일부터 14일', () => {
  expect(nextSavingTaskOpen(trip, '2027-01-01')).toBe(true);
  expect(nextSavingTaskOpen(trip, '2027-01-14')).toBe(true);
  expect(nextSavingTaskOpen(trip, '2027-01-15')).toBe(false);
  expect(nextSavingTaskOpen(trip, '2026-12-31')).toBe(false);
});

it('저축·투자 그림 키(2026-12-09): 종류 칩 6개마다 하나 + 그 밖의 이름은 모두 공통 키', () => {
  const names = {
    lump: '목돈',
    installment: '적금',
    invest: '투자',
    stock: '주식',
    gold: '금',
    pension: '연금',
  } satisfies Record<SavingChip, string>;
  for (const c of SAVING_KINDS) expect(SAVING_ART[c]).toMatch(/^saving-/);
  expect(Object.keys(SAVING_ART)).toHaveLength(6);
  expect(SAVING_ART_KEYS).toHaveLength(7);
  expect(new Set(SAVING_ART_KEYS).size).toBe(SAVING_ART_KEYS.length);
  expect(savingArtKey('적금', names)).toBe('saving-installment');
  expect(savingArtKey(' 연금 ', names)).toBe('saving-pension');
  // 예전 칩 이름(여행·결혼 비용·출산·육아 …)도 이제 직접 정한 이름과 같이 공통 그림
  for (const n of ['여행', '결혼 비용', '내 집 마련', '출산·육아', '우리 강아지'])
    expect(savingArtKey(n, names)).toBe(SAVING_ART_CUSTOM);
  // 큰 자리(W-12 달성 축하, 2026-12-14): 같은 그림의 큰 파일 키
  expect(savingArtLargeKey(savingArtKey('목돈', names))).toBe('saving-lump-lg');
  expect(savingArtLargeKey(savingArtKey('여행', names))).toBe('saving-custom-lg');
  expect(new Set(SAVING_ART_KEYS.map(savingArtLargeKey)).size).toBe(7);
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
