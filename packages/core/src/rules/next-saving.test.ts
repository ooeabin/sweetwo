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
  SAVING_CHIP_GROUPS,
  SAVING_CHIPS,
  savingArtKey,
  savingChipGroups,
  savingChips,
  type SavingChip,
} from './next-saving';

it('이름 칩 표(19): 두 사람 사이마다 일곱(2026-12-02 ‘적금’ 하나 더함)', () => {
  expect(savingChips('engaged')).toEqual([
    'wedding',
    'newlywed_home',
    'honeymoon',
    'dowry',
    'emergency',
    'home',
    'installment',
  ]);
  expect(savingChips('married')).toEqual([
    'home',
    'travel',
    'emergency',
    'car',
    'childcare',
    'retire',
    'installment',
  ]);
  // 2026-11-30: ‘같이 살아요’를 합친 ‘연애 중이에요’
  expect(savingChips('dating')).toEqual([
    'travel',
    'emergency',
    'date',
    'wedding',
    'moving',
    'home',
    'installment',
  ]);
  expect(savingChips('living_together')).toEqual(savingChips('dating'));
  expect(savingChips(null)).toEqual(savingChips('dating'));
  expect(Object.keys(SAVING_CHIPS)).not.toContain('living_together');
  for (const m of Object.keys(SAVING_CHIPS) as (keyof typeof SAVING_CHIPS)[]) {
    expect(SAVING_CHIPS[m]).toHaveLength(7);
    expect(new Set(SAVING_CHIPS[m]).size).toBe(7);
  }
});

it('결혼 말 규칙: 신혼집·신혼여행·혼수는 결혼 준비 중에만(연애 중 ‘결혼 비용’은 사용자 결정 예외)', () => {
  const marry: SavingChip[] = ['newlywed_home', 'honeymoon', 'dowry'];
  for (const m of ['married', 'dating', 'undecided'] as const)
    for (const c of marry) expect(SAVING_CHIPS[m]).not.toContain(c);
  for (const c of marry) expect(SAVING_CHIPS.engaged).toContain(c);
  expect(SAVING_CHIPS.married).not.toContain('wedding');
});

it('두 사람 사이 3지선다(2026-11-30): 같이 살아요는 연애 중이에요로 봄', () => {
  expect(RELATIONS).toEqual(['married', 'engaged', 'dating']);
  expect(normalizeMarriage('living_together')).toBe('dating');
  expect(normalizeMarriage('married')).toBe('married');
  expect(normalizeMarriage('undecided')).toBe('undecided');
  expect(normalizeMarriage(null)).toBeNull();
  // 섞은 칩은 모두 예전 표에 있던 이름
  expect(savingChipGroups('living_together')).toEqual(savingChipGroups('dating'));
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

it('W-12b 선택지: 기한 지남이면 맨 위 기한 새로 정하기', () => {
  expect(nextSavingOptions('deadline', 'dating')).toEqual([
    'redeadline',
    ...savingChips('dating'),
    'custom',
  ]);
  expect(nextSavingOptions('achieved', 'engaged')).toEqual([...savingChips('engaged'), 'custom']);
});

it('다음 저금 띠(H-06 11번): 기한 다음 달 1일부터 14일', () => {
  expect(nextSavingTaskOpen(trip, '2027-01-01')).toBe(true);
  expect(nextSavingTaskOpen(trip, '2027-01-14')).toBe(true);
  expect(nextSavingTaskOpen(trip, '2027-01-15')).toBe(false);
  expect(nextSavingTaskOpen(trip, '2026-12-31')).toBe(false);
});

it('저축·투자 그림 키(2026-11-26): 이름 칩마다 하나 + 직접 정한 이름은 공통 키', () => {
  const names = {
    wedding: '결혼 비용',
    newlywed_home: '신혼집',
    honeymoon: '신혼여행',
    dowry: '혼수',
    emergency: '비상금',
    home: '내 집 마련',
    travel: '여행',
    car: '차',
    childcare: '육아',
    retire: '노후',
    moving: '이사',
    appliance: '가전',
    anniv_gift: '기념일 선물',
    date: '데이트 비용',
    lump: '목돈',
    birth: '출산',
    furniture: '가구',
    child_edu: '자녀 교육',
    self_dev: '자기계발',
    family_event: '경조사',
    holiday: '명절',
    housing_sub: '주택청약',
    installment: '적금',
    invest: '투자',
    pension: '연금',
    // 2026-12-02 더한 칩(앱 copy.chipNames와 같아야 함)
    wedding_hall: '예식장',
    studio: '스튜디오',
    dress: '드레스',
    makeup: '메이크업',
    jewelry: '예물',
    yedan: '예단',
    jeonse: '전세금',
    interior: '인테리어',
    repair: '집수리',
    postpartum: '산후조리',
    parents_trip: '효도 여행',
    parents_gift: '부모님 선물',
    pet: '반려동물',
    hobby: '취미',
    exercise: '운동',
    device: '전자기기',
    checkup: '건강검진',
    license: '자격증',
    language: '어학연수',
    stock: '주식',
    gold: '금',
    camping: '캠핑',
    golf: '골프',
    instrument: '악기',
  } satisfies Record<SavingChip, string>;
  // 모든 칩(네 사이 표의 칩 전부)에 키가 있고 서로 다름
  const all = new Set(Object.values(SAVING_CHIPS).flat());
  for (const c of all) expect(SAVING_ART[c]).toMatch(/^saving-/);
  expect(new Set(SAVING_ART_KEYS).size).toBe(SAVING_ART_KEYS.length);
  expect(savingArtKey('결혼 비용', names)).toBe('saving-wedding');
  expect(savingArtKey(' 신혼여행 ', names)).toBe('saving-honeymoon');
  expect(savingArtKey('우리 강아지', names)).toBe(SAVING_ART_CUSTOM);
  // 묶음의 모든 칩에도 키가 있음, 예전 이름(‘출산·육아’, ‘가전·가구’)은 별칭으로 같은 그림
  for (const g of SAVING_CHIP_GROUPS)
    for (const c of g.chips) expect(SAVING_ART[c]).toMatch(/^saving-/);
  const aliases = { '출산·육아': 'childcare', '가전·가구': 'appliance' } as const;
  expect(savingArtKey('출산·육아', names, aliases)).toBe('saving-childcare');
  expect(savingArtKey('가전·가구', names, aliases)).toBe('saving-appliance');
  expect(savingArtKey('출산·육아', names)).toBe(SAVING_ART_CUSTOM);
});

it('칩 묶음(2026-12-02): ‘추천’ 칩도 제 주제 묶음에 그대로, 결혼 말은 결혼했어요·준비 중에만, 표 안 칩은 한 번씩', () => {
  const flat = SAVING_CHIP_GROUPS.flatMap((g) => g.chips);
  expect(new Set(flat).size).toBe(flat.length);
  // 네 사이 추천 칩은 모두 어느 묶음에 있음
  for (const c of new Set(Object.values(SAVING_CHIPS).flat())) expect(flat).toContain(c);
  const dating = savingChipGroups('dating');
  expect(dating.map((g) => g.group)).not.toContain('marriage');
  expect(dating.flatMap((g) => g.chips)).not.toContain('newlywed_home');
  // 2026-12-02: 추천에 있는 칩(여행·비상금 …)도 묶음에 그대로 있음
  for (const c of savingChips('dating')) {
    if (c !== 'wedding') expect(dating.flatMap((g) => g.chips)).toContain(c);
  }
  // 묶음 순서: ‘재테크’가 맨 위(2026-12-02 사용자 결정)
  expect(dating[0]?.group).toBe('finance');
  // 결혼 묶음은 결혼 준비 중에만(2026-12-02 사용자 결정: 이미 결혼한 사람에게는 안 보임)
  const engaged = savingChipGroups('engaged');
  expect(engaged.map((g) => g.group)).toContain('marriage');
  const married = savingChipGroups('married');
  expect(married.map((g) => g.group)).not.toContain('marriage');
  // 결혼했어요도 ‘신혼집’은 그대로(집 묶음), 연애 중에는 숨김
  expect(married.find((g) => g.group === 'house')?.chips).toContain('newlywed_home');
  expect(dating.find((g) => g.group === 'house')?.chips).not.toContain('newlywed_home');
  // 목적이 뚜렷한 ‘주택청약’은 재테크가 아니라 집 묶음
  expect(married.find((g) => g.group === 'house')?.chips).toContain('housing_sub');
});
