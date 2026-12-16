import { chanwoo } from './supabase';
import type { MemDb } from './app-db';

// 홈·월급 e2e 공통 준비: 온보딩을 마친 찬우(혼자, 각자, 실수령 350만, 월급날 25일), 저금 항목 청약(목표 금액 없음)·내 집 마련,
// 월급 계획과 9월 월급 체크리스트(9월 25일 ~ 10월 24일).
// 2026-11-28 생활비·고정지출 기본 줄 없앰: 그 자리는 칩 줄 ‘식비’(생활비 묶음)·‘공과금’(주거 묶음)
const LINES: [string, string | null, number, string | null][] = [
  ['saving', 'goal-e', 440_000, null],
  ['saving', 'goal-h', 950_000, null],
  ['custom', null, 880_000, '공과금'],
  ['custom', null, 880_000, '식비'],
  ['custom', null, 350_000, '용돈'], // 2026-12-01 용돈 줄(kind allowance) 없앰: 직접 추가 줄
];

/** 온보딩을 마친 찬우: 저금 항목(청약, 내 집 마련), 월급 계획, 9월 월급 체크리스트 */
export function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    space_id: 'space-1',
    onboarding_done_at: '2026-10-01T00:00:00Z',
    onboarding_step: 'O-55',
    monthly_income: 3_500_000,
    payday: 25,
    birth_year: 1994,
  });
  db.space = {
    id: 'space-1',
    created_by: chanwoo.id,
    // 2026-12-07 ADR 0013: 앱은 둘이어야 시작한다. 온보딩을 마친 사람이 홈에 있으면 늘 연결된 상태라
    // 공통 시드의 기본값도 ‘연결됨’이다(혼자 쓰기를 보는 테스트는 couple_state를 solo로 바꿔 쓴다)
    couple_state: 'connected',
    marriage_status: 'married',
    wedding_date: '2025-05-17',
    joint_cycle_day: null,
    holiday_shift: true,
    partner_nickname: '예빈',
    split_ratio: null,
    partner_income: null,
    partner_income_unknown: false,
    partner_income_estimated: false,
    base_day: null,
    base_day_last: false,
    version: 1,
  };
  // 저금 항목(ADR 0007): ‘같이’ 저금(주인 없음, 2026-11-30 늘 공동). 청약은 목표 금액 없이 모으는 항목
  const goal = (
    id: string,
    name: string,
    priority: number,
    target: number | null,
    deadline: string | null,
  ) => ({
    id,
    template: 'custom',
    name,
    kind: 'once',
    priority,
    target_amount: target,
    other_held: 0,
    deadline,
    status: 'active',
    owner_user_id: null,
    created_by: chanwoo.id,
    visibility: 'all',
    details: {},
    closed_at: null,
    deleted_at: null,
    created_at: '2026-10-01T00:00:00Z',
  });
  db.goals.push(
    goal('goal-e', '청약', 0, null, null),
    goal('goal-h', '내 집 마련', 1, 150_000_000, '2031-10-01'),
  );
  const split_line = LINES.map(([kind, goal_id, amount, name], i) => ({
    id: `split-1-line-${i}`,
    split_id: 'split-1',
    kind,
    goal_id,
    user_id: null,
    name,
    amount,
    sort: i,
    category: name === '식비' ? 'living' : name === '공과금' ? 'housing' : null,
  }));
  // 공동 월급 계획 하나(owner_user_id null)
  db.splits.push({
    id: 'split-1',
    owner_user_id: null,
    name: '기본 템플릿',
    is_active: true,
    version: 1,
    split_line,
  });
  db.checklists.push({
    id: 'checklist-1',
    split_id: 'split-1',
    owner_user_id: null,
    label: '9월 월 수입',
    cycle_start: '2026-09-25',
    cycle_end: '2026-10-24',
    state: 'open',
    pay_check_line: split_line.map((l) => ({
      ...l,
      id: `${l.id}-c`,
      planned: l.amount,
      actual: null,
      state: 'wait',
      checked_by: null,
      checked_at: null,
    })),
  });
}
