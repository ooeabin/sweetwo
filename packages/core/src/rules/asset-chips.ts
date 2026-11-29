import type { AssetSide } from './asset';

/**
 * 자산·부채 칩 표 하나(2026-11-29 사용자 결정 ‘칩 표 하나로’, docs/spec/23 ‘자산·부채 칩 표’).
 * F-01 요약 빈 상태, F-02 자산·부채 탭 빈 상태, F-03 `?chip=` 입구(F-04a ‘통장 추가하기’ 포함)가 모두 이 표를 쓴다.
 * 지출 칩(W-01e)과 같은 구조: 맨 위 ‘자주 쓰는 것’ 6개 + ‘더 보기’ 주제 묶음(한 주제 한 단어).
 * 칩 이름은 한 가지만(‘A·B’ 금지). 칩마다 기존 묶음·세부 종류(assetGroups의 grp·kind)로 저장하고, 칩 이름이 항목 이름이 된다(F-04에서 고침).
 * 자산 종류 이름(assetGroups, F-03 종류 고르기·F-02 묶음 머리)은 그대로 둔다(‘자산 종류 이름 그대로’ 사용자 결정).
 */
export interface AssetChip {
  /** `?chip=` 값. 자산·부채 칩 사이에서 겹치지 않음 */
  key: string;
  side: AssetSide;
  name: string;
  grp: string;
  kind: string;
}
export interface AssetChipGroup {
  key: string;
  side: AssetSide;
  /** 묶음 제목(한 단어) */
  title: string;
  chips: AssetChip[];
}

const a = (key: string, name: string, grp: string, kind: string): AssetChip => ({
  key,
  side: 'asset',
  name,
  grp,
  kind,
});
const d = (key: string, name: string, grp: string, kind: string): AssetChip => ({
  key,
  side: 'debt',
  name,
  grp,
  kind,
});

export const ASSET_CHIP_GROUPS: readonly AssetChipGroup[] = [
  {
    key: 'cash',
    side: 'asset',
    title: '현금성',
    chips: [
      a('bank', '통장', 'cash', 'bank'),
      a('parking', '파킹통장', 'cash', 'parking'),
      a('cma', 'CMA', 'cash', 'parking'),
      a('cash', '현금', 'cash', 'cash'),
      a('foreign', '외화 예금', 'cash', 'foreign'),
    ],
  },
  {
    key: 'deposit',
    side: 'asset',
    title: '예금',
    chips: [
      a('term_deposit', '예금', 'deposit', 'term_deposit'),
      a('saving', '적금', 'deposit', 'saving'),
      a('policy_saving', '정책형 적금', 'deposit', 'policy_saving'),
    ],
  },
  {
    key: 'subscription',
    side: 'asset',
    title: '청약',
    chips: [a('housing_subscription', '주택청약', 'subscription', 'housing_subscription')],
  },
  {
    key: 'invest',
    side: 'asset',
    title: '투자',
    chips: [
      a('stock', '주식', 'invest', 'stock_kr'),
      a('stock_us', '해외 주식', 'invest', 'stock_us'),
      a('etf', 'ETF', 'invest', 'etf'),
      a('fund', '펀드', 'invest', 'fund'),
      a('bond', '채권', 'invest', 'bond'),
      a('isa', 'ISA', 'invest', 'isa'),
      a('gold', '금', 'invest', 'gold'),
      a('crypto', '가상자산', 'invest', 'crypto'),
    ],
  },
  {
    key: 'pension',
    side: 'asset',
    title: '연금',
    chips: [
      a('pension_saving', '연금저축', 'pension', 'pension_saving'),
      a('irp', 'IRP', 'pension', 'irp'),
      a('dc', '퇴직연금', 'pension', 'dc'),
      a('pension_insurance', '개인연금보험', 'pension', 'pension_insurance'),
    ],
  },
  {
    key: 'insurance',
    side: 'asset',
    title: '보험',
    chips: [
      a('saving_insurance', '저축보험', 'insurance', 'saving_insurance'),
      a('variable_insurance', '변액보험', 'insurance', 'variable_insurance'),
    ],
  },
  {
    key: 'real_estate',
    side: 'asset',
    title: '부동산',
    chips: [
      a('jeonse', '전세 보증금', 'real_estate', 'deposit_money'),
      a('wolse', '월세 보증금', 'real_estate', 'deposit_money'),
      a('house', '주택', 'real_estate', 'house'),
      a('presale', '분양권', 'real_estate', 'presale'),
    ],
  },
  { key: 'car', side: 'asset', title: '차', chips: [a('car', '자동차', 'etc', 'car')] },
  { key: 'etc', side: 'asset', title: '기타', chips: [a('lent', '빌려준 돈', 'etc', 'lent')] },
  {
    key: 'housing_loan',
    side: 'debt',
    title: '주택',
    chips: [
      d('jeonseLoan', '전세 대출', 'housing_loan', 'jeonse_loan'),
      d('mortgage', '주택담보대출', 'housing_loan', 'mortgage'),
      d('interimLoan', '중도금 대출', 'housing_loan', 'interim_loan'),
      d('balanceLoan', '잔금 대출', 'housing_loan', 'interim_loan'),
    ],
  },
  {
    key: 'credit',
    side: 'debt',
    title: '신용',
    chips: [
      d('creditLoan', '신용대출', 'credit', 'credit_loan'),
      d('overdraft', '마이너스통장', 'credit', 'overdraft'),
      d('cardLoan', '카드론', 'credit', 'card_loan'),
      d('cashService', '현금서비스', 'credit', 'card_loan'),
      d('revolving', '리볼빙', 'credit', 'revolving'),
    ],
  },
  {
    key: 'installment',
    side: 'debt',
    title: '할부',
    chips: [
      d('cardInstallment', '카드 할부', 'installment', 'card_installment'),
      d('carInstallment', '자동차 할부', 'installment', 'car_installment'),
    ],
  },
  {
    key: 'student',
    side: 'debt',
    title: '학자금',
    chips: [d('studentLoan', '학자금 대출', 'student', 'student_loan')],
  },
  {
    key: 'other_loan',
    side: 'debt',
    title: '기타',
    chips: [
      d('policyLoan', '보험계약대출', 'other_loan', 'policy_loan'),
      d('securedLoan', '예적금담보대출', 'other_loan', 'secured_loan'),
      d('familyLoan', '가족에게 빌린 돈', 'personal', 'family_loan'),
      d('friendLoan', '지인에게 빌린 돈', 'personal', 'family_loan'),
    ],
  },
];

/** 맨 위 ‘자주 쓰는 것’ 6개(쪽마다, 이 순서로 보임) */
export const ASSET_CHIP_TOP: Readonly<Record<AssetSide, readonly string[]>> = {
  asset: ['bank', 'saving', 'term_deposit', 'stock', 'jeonse', 'car'],
  debt: ['creditLoan', 'mortgage', 'jeonseLoan', 'studentLoan', 'cardInstallment', 'overdraft'],
};

export const assetChips: readonly AssetChip[] = ASSET_CHIP_GROUPS.flatMap((g) => g.chips);
export const assetChip = (key: string | null | undefined) =>
  key ? assetChips.find((c) => c.key === key) : undefined;

/** 화면에 그릴 쪽별 칩: 맨 위 6개 + 나머지 묶음(맨 위 칩은 묶음에서 뺌, 빈 묶음은 뺌) */
export function assetChipsOf(side: AssetSide) {
  const topKeys = ASSET_CHIP_TOP[side];
  const top = topKeys.flatMap((k) => assetChips.filter((c) => c.key === k && c.side === side));
  const groups = ASSET_CHIP_GROUPS.filter((g) => g.side === side)
    .map((g) => ({ ...g, chips: g.chips.filter((c) => !topKeys.includes(c.key)) }))
    .filter((g) => g.chips.length > 0);
  return { top, groups };
}
