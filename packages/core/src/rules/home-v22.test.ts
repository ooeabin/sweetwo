import { describe, expect, it } from 'vitest';
import { moneyInPeriod } from './money-in-period';
import {
  pickHero,
  pickHeroes,
  pickMonthLine,
  pickTopTask,
  pickTopTasks,
  pushReaskOpen,
  reconcileTask,
  type HeroGoal,
  type MonthChecklist,
  type MonthLineInput,
  type TopTaskInput,
} from './home';

// 19 ‘홈 v2.2’. 찬우(c, 시작한 사람), 예빈(y, 합류한 사람)
const MAN = 10_000;
const goal = (o: Partial<HeroGoal> & { id: string }): HeroGoal => ({
  name: o.id,
  status: 'active',
  closed_at: null,
  owner_user_id: 'c',
  target_amount: null,
  deadline: null,
  saved: 0,
  ...o,
});

describe('pickHero(H-10 대표 저금)', () => {
  const goals = [
    goal({ id: '비상금', saved: 900 * MAN }),
    goal({ id: '여행', target_amount: 300 * MAN, saved: 150 * MAN }),
    goal({ id: '가전', target_amount: 200 * MAN, saved: 160 * MAN }),
    goal({ id: '예빈 적금', owner_user_id: 'y', target_amount: 100 * MAN, saved: 99 * MAN }),
    goal({ id: '끝난 것', target_amount: 100 * MAN, saved: 100 * MAN, status: 'achieved' }),
  ];
  it('‘같이’ 저금과 주인 있는 저금 모두에서 목표 금액에 가까운 것 먼저, 달성한 것 빼고(2026-11-30 늘 공동)', () => {
    expect(pickHeroes({ goals }).map((h) => h.goal.id)).toEqual(['예빈 적금', '가전', '여행']);
    expect(pickHero({ goals })?.goal.id).toBe('예빈 적금');
    expect(pickHero({ goals: [] })).toBeNull();
  });
});

describe('pickMonthLine(H-11 상태)', () => {
  const base: MonthLineInput = {
    today: '2026-11-13',
    paydayNone: false,
    base: 25,
  };
  const cur = (lines: MonthChecklist['lines']) => ({
    id: 'cl',
    cycle_start: '2026-10-25',
    cycle_end: '2026-11-24',
    lines,
  });
  it('첫 월급날 전(소급 없음)', () => {
    expect(pickMonthLine({ ...base, firstPayday: '2026-11-25' })).toMatchObject({
      kind: 'first',
      date: '2026-11-25',
      to: '/salary',
    });
  });
  it('월급날 손 줄 남음 → 월급 전 확인 기간이면 W-05', () => {
    const c = cur([
      { state: 'wait' },
      { state: 'checked' },
      { state: 'wait', auto: true, auto_due: '2026-10-26' },
    ]);
    expect(pickMonthLine({ ...base, today: '2026-10-25', current: c })).toMatchObject({
      kind: 'payday',
      left: 1,
      to: '/salary',
    });
    // 월급날이 지나면 “월급날이에요” 대신 날짜 문장(2026-11-13 UX B M2), 이동은 W-02 그대로
    expect(pickMonthLine({ ...base, current: c })).toMatchObject({
      kind: 'left',
      cycleStart: '2026-10-25',
      left: 1,
      to: '/salary',
    });
    expect(pickMonthLine({ ...base, today: '2026-11-22', current: c })).toMatchObject({
      kind: 'review',
      left: 1,
      to: '/salary',
    });
  });
  it('자동 줄뿐 → “26일에 3개 나가요”', () => {
    const c = cur([
      { state: 'wait', auto: true, auto_due: '2026-10-26' },
      { state: 'wait', auto: true, auto_due: '2026-10-26' },
      { state: 'wait', auto: true, auto_due: '2026-10-26' },
    ]);
    expect(pickMonthLine({ ...base, current: c })).toMatchObject({
      kind: 'auto_only',
      next: { date: '2026-10-26', count: 3 },
    });
  });
  it('지난 달 끝 + 다음 월급날까지 12일 + 늦은 확인', () => {
    const c = cur([{ state: 'checked' }, { state: 'checked', auto: true }]);
    expect(pickMonthLine({ ...base, current: c })).toMatchObject({
      kind: 'done',
      finish: 'all',
      nextPayday: '2026-11-25',
      daysLeft: 12,
      late: 0,
    });
    const prev = {
      id: 'p',
      cycle_start: '2026-09-25',
      cycle_end: '2026-10-24',
      lines: [{ state: 'skipped' }],
    };
    expect(pickMonthLine({ ...base, current: c, previous: prev })).toMatchObject({
      kind: 'done',
      late: 1,
      to: '/salary?cycle=last',
    });
  });
  it('날짜 없음(H-13), 관리하지 않는 쪽, 월급 없음, 못 불러옴', () => {
    const period = moneyInPeriod(
      [{ amount: 200 * MAN, received_on: '2026-10-25' }],
      '2026-11-13',
      380 * MAN,
    );
    expect(pickMonthLine({ ...base, paydayNone: true, period })).toMatchObject({
      kind: 'period',
      display: 'bar',
      fillPct: 52,
      full: false,
    });
    expect(pickMonthLine({ ...base, paydayNone: true })).toMatchObject({
      kind: 'period',
      display: 'none',
    });
    // 월급 0원도 평소 줄(2026-11-19): 막는 ‘월급 알려 주기’ 줄 없음, 확인 목록이 아직 없으면 첫 월급날 줄
    expect(pickMonthLine({ ...base })).toMatchObject({ kind: 'first', date: null });
    expect(pickMonthLine({ ...base, error: true }).kind).toBe('error');
  });
});

it('잔액 맞추기 띠(H-06 12번): 90일마다 14일 동안', () => {
  const o = { hasSaving: true, lastReconciledOn: null, firstSavingOn: '2026-08-01' };
  expect(reconcileTask({ ...o, today: '2026-10-29' })).toBeNull();
  expect(reconcileTask({ ...o, today: '2026-10-30' })).toEqual({
    key: 'reconcile:2026-10-30',
    due: '2026-10-30',
  });
  expect(reconcileTask({ ...o, today: '2026-11-12' })?.key).toBe('reconcile:2026-10-30');
  expect(reconcileTask({ ...o, today: '2026-11-13' })).toBeNull();
  expect(reconcileTask({ ...o, today: '2027-01-28' })?.due).toBe('2027-01-28');
  expect(reconcileTask({ ...o, lastReconciledOn: '2026-11-01', today: '2026-11-13' })).toBeNull();
  expect(reconcileTask({ ...o, hasSaving: false, today: '2026-10-30' })).toBeNull();
});

describe('pickTopTask(H-06 16순서)', () => {
  const base: TopTaskInput = {
    today: '2026-11-13',
    now: '2026-11-13T03:00:00Z',
    meId: 'c',
    coupleState: 'connected',
    unlinkRequestedBy: null,
    reconnectFrom: null,
    onboardedOn: '2026-11-01',
    savingCount: 1,
  };
  const req = { id: 'r', from: 'y', status: 'open', expires_at: '2026-11-18T00:00:00Z' };
  it('없으면 null', () => expect(pickTopTask(base)).toBeNull());
  it('순서: 해제 > 다시 연결 > 순위 > 월급 바뀜 > 첫 저금(3·4번 없앰, 2026-11-30)', () => {
    const all: TopTaskInput = {
      ...base,
      unlinkRequestedBy: 'y',
      reconnectFrom: 'y',
      rankRequest: req,
      salaryChanged: { appliedDay: '2026-11-10', done: false },
      savingCount: 0,
    };
    const order: string[] = [];
    let i: TopTaskInput = all;
    for (let n = 0; n < 7; n++) {
      const t = pickTopTask(i);
      if (!t) break;
      order.push(t.kind);
      i = { ...i, closedKeys: [...(i.closedKeys ?? []), t.key] };
    }
    expect(order).toEqual([
      'unlink',
      'reconnect',
      'rank_request',
      'salary_changed',
      'first_saving',
    ]);
  });
  it('요청: 내가 보낸 것·만료·닫힌 상태는 없음', () => {
    expect(pickTopTask({ ...base, rankRequest: { ...req, from: 'c' } })).toBeNull();
    expect(
      pickTopTask({ ...base, rankRequest: { ...req, expires_at: '2026-11-13T02:00:00Z' } }),
    ).toBeNull();
    expect(pickTopTask({ ...base, rankRequest: { ...req, status: 'accepted' } })).toBeNull();
    expect(pickTopTask({ ...base, rankRequest: req })).toMatchObject({
      kind: 'rank_request',
      to: '/assets/rank/consent/r',
    });
  });
  it('월급날 확인(5b, 2026-11-17): 요청·자산 공개 다음, 월급 바뀜 앞. 월급날 확인할 게 없으면 없음', () => {
    const monthCheck = {
      kind: 'payday' as const,
      left: 1,
      late: 0,
      cycleStart: '2026-11-13',
      to: '/salary',
    };
    expect(pickTopTask({ ...base, monthCheck })).toEqual({
      kind: 'month_check',
      check: monthCheck,
      key: 'month_check',
      to: '/salary',
    });
    expect(pickTopTask({ ...base, monthCheck: null })).toBeNull();
    expect(
      pickTopTask({
        ...base,
        monthCheck,
        salaryChanged: { appliedDay: '2026-11-10', done: false },
      })?.kind,
    ).toBe('month_check');
    expect(pickTopTask({ ...base, monthCheck, rankRequest: req })?.kind).toBe('rank_request');
    // 두 칸에 세지 않음: 월급날 확인 + 첫 저금 + 초대(2026-11-17)
    expect(
      pickTopTasks({ ...base, monthCheck, savingCount: 0, coupleState: 'not_joined' }).map(
        (t) => t.kind,
      ),
    ).toEqual(['month_check', 'first_saving', 'invite']);
  });
  it('연결할 때 자산 공개(5a, 2026-11-16 B5): 순위 요청 다음, 월급 바뀜 앞, 연결됐을 때만', () => {
    expect(pickTopTask({ ...base, assetSharePending: true })).toEqual({
      kind: 'asset_share',
      key: 'asset_share',
      to: '/assets/share',
    });
    expect(pickTopTask({ ...base, assetSharePending: true, coupleState: 'solo' })).toBeNull();
    expect(
      pickTopTask({
        ...base,
        assetSharePending: true,
        rankRequest: req,
        salaryChanged: { appliedDay: '2026-11-10', done: false },
      })?.kind,
    ).toBe('rank_request');
    expect(
      pickTopTask({
        ...base,
        assetSharePending: true,
        salaryChanged: { appliedDay: '2026-11-10', done: false },
      })?.kind,
    ).toBe('asset_share');
  });
  it('자동 줄 고르기 → 알림 다시 묻기 → 다음 저금 → 잔액 맞추기 → 파트너 저금 → 날짜 → 초대 → 기다리는 합류자', () => {
    const o: TopTaskInput = {
      ...base,
      today: '2027-01-02',
      now: '2027-01-02T00:00:00Z',
      coupleState: 'not_joined',
      autoPickOpen: true,
      pushReask: true,
      paydayNone: true,
      deadlineGoals: [
        {
          id: 'g',
          name: '여행',
          status: 'active',
          closed_at: null,
          target_amount: 300,
          deadline: '2026-12',
          saved: 100,
        },
      ],
      reconcile: { key: 'reconcile:2026-12-30', due: '2026-12-30' },
      cares: [
        {
          id: 'k',
          name: '엄마 생신',
          date_rule: 'solar_yearly',
          month: 1,
          day: 5,
          leap: false,
          once_on: null,
        },
      ],
      waitingJoiner: { name: '예빈' },
    };
    const order: string[] = [];
    let i = o;
    for (let n = 0; n < 9; n++) {
      const t = pickTopTask(i);
      if (!t) break;
      order.push(t.kind);
      i = { ...i, closedKeys: [...(i.closedKeys ?? []), t.key] };
    }
    expect(order).toEqual([
      'auto_pick',
      'push_reask',
      'next_saving',
      'reconcile',
      'care',
      'invite',
      'waiting_joiner',
    ]);
  });
  it('쓸 곳 메모 날짜(7일 안, 안 낸 것)', () => {
    const notes = [
      {
        id: 'n',
        name: '예식장 잔금',
        due_on: '2026-11-20',
        paid: false,
        goal_id: 'g',
      },
      { id: 'm', name: '계약금', due_on: '2026-11-14', paid: true, goal_id: 'g' },
    ];
    expect(pickTopTask({ ...base, notes })).toMatchObject({
      kind: 'note',
      date: '2026-11-20',
      to: '/salary/items/g/notes',
    });
  });
});

describe('pickTopTasks(띠 두 칸, 2026-11-13 UX B M5)', () => {
  const base: TopTaskInput = {
    today: '2026-11-13',
    now: '2026-11-13T03:00:00Z',
    meId: 'c',
    coupleState: 'connected',
    unlinkRequestedBy: null,
    reconnectFrom: null,
    onboardedOn: '2026-11-01',
    savingCount: 0,
  };
  it('첫 칸은 순서대로, 둘째 칸은 사람이 보낸 요청이 먼저(잔액 맞추기가 순위 요청을 가리지 않음)', () => {
    const req = { id: 'r', from: 'y', status: 'open', expires_at: '2026-11-18T00:00:00Z' };
    const t = pickTopTasks({
      ...base,
      savingCount: 1,
      monthCheck: null,
      autoPickOpen: true,
      reconcile: { key: 'reconcile:2026-11-10', due: '2026-11-10' },
      rankRequest: req,
    });
    expect(t.map((x) => x.kind)).toEqual(['rank_request', 'auto_pick']);
    const u = pickTopTasks({
      ...base,
      savingCount: 1,
      autoPickOpen: true,
      reconcile: { key: 'reconcile:2026-11-10', due: '2026-11-10' },
      waitingJoiner: { name: '예빈' },
    });
    expect(u.map((x) => x.kind)).toEqual(['auto_pick', 'waiting_joiner']);
  });
  it('요청이 없으면 다음 순서', () => {
    const t = pickTopTasks({ ...base, reconcile: { key: 'r', due: '2026-11-10' } });
    expect(t.map((x) => x.kind)).toEqual(['first_saving', 'reconcile']);
  });
  it('미합류 초대도 둘째 칸에', () => {
    const t = pickTopTasks({
      ...base,
      coupleState: 'not_joined',
      reconcile: { key: 'r', due: '2026-11-10' },
    });
    expect(t.map((x) => x.kind)).toEqual(['first_saving', 'invite']);
  });
  it('하나뿐이면 하나, 없으면 빈 배열', () => {
    expect(pickTopTasks({ ...base, savingCount: 1 })).toEqual([]);
    expect(pickTopTasks(base).map((x) => x.kind)).toEqual(['first_saving']);
  });
});

describe('띠 5c 다 모았어요, 11a 다음엔 뭘 모을까요(2026-11-20)', () => {
  const base: TopTaskInput = {
    today: '2026-11-25',
    now: '2026-11-25T03:00:00Z',
    meId: 'c',
    coupleState: 'connected',
    unlinkRequestedBy: null,
    reconnectFrom: null,
    onboardedOn: '2026-09-01',
    savingCount: 1,
  };
  const ach = { id: 'g1', name: '여행' };
  it('5c: 다 모았는데 아직 안 고른 저금이 있으면 그 띠, 누르면 W-12', () => {
    const t = pickTopTask({ ...base, achievedGoal: ach });
    expect(t).toMatchObject({
      kind: 'goal_achieved',
      name: '여행',
      to: '/salary/items/g1/achieved',
    });
  });
  it('5c 순서: 월급날 확인(5b) 다음, 월급 바뀜(6)·첫 저금 앞', () => {
    const mc = {
      kind: 'payday' as const,
      left: 1,
      late: 0,
      cycleStart: '2026-11-25',
      to: '/salary',
    };
    const t = pickTopTasks(
      {
        ...base,
        achievedGoal: ach,
        monthCheck: mc,
        salaryChanged: { appliedDay: '2026-11-24', done: false },
      },
      5,
    );
    expect(t.map((x) => x.kind)).toEqual(['month_check', 'goal_achieved', 'salary_changed']);
  });
  it('5c는 고르면(achievedGoal 없음) 사라짐', () => {
    expect(pickTopTask(base)).toBeNull();
  });
  it('11a: 모으는 저금이 없고 그만 모은 것이 있으면 “다음엔 뭘 모을까요?” → W-01 저축·투자 묶음', () => {
    const t = pickTopTask({ ...base, savingCount: 0, hasClosedSaving: true });
    expect(t).toMatchObject({ kind: 'next_goal', to: '/salary/plan?from=home#saving' });
  });
  it('11a: 그만 모은 것이 없으면(저금을 만든 적 없음) 없음, 모으는 저금이 있어도 없음', () => {
    expect(pickTopTask({ ...base, savingCount: 0 })).toBeNull();
    expect(pickTopTask({ ...base, savingCount: 1, hasClosedSaving: true })).toBeNull();
  });
  it('11a: 안 고른 달성(5c)·첫 저금(7)과는 같이 안 뜸(하나로 합침)', () => {
    expect(
      pickTopTasks({ ...base, savingCount: 0, hasClosedSaving: true, achievedGoal: ach }).map(
        (x) => x.kind,
      ),
    ).toEqual(['goal_achieved']);
    expect(
      pickTopTasks({
        ...base,
        savingCount: 0,
        hasClosedSaving: true,
        onboardedOn: '2026-11-20',
      }).map((x) => x.kind),
    ).toEqual(['first_saving']);
  });
});

describe('pushReaskOpen(띠 10번 기간)', () => {
  const o = { paydayNone: false, onboardedOn: '2026-11-01' };
  it('다가오는 월급날 3일 전 ~ 당일', () => {
    expect(pushReaskOpen({ ...o, today: '2026-11-21', nextPayday: '2026-11-25' })).toBe(false);
    expect(pushReaskOpen({ ...o, today: '2026-11-22', nextPayday: '2026-11-25' })).toBe(true);
    expect(pushReaskOpen({ ...o, today: '2026-11-25', nextPayday: '2026-11-25' })).toBe(true);
    expect(pushReaskOpen({ ...o, today: '2026-11-25', nextPayday: null })).toBe(false);
  });
  it('날짜 없음은 온보딩 7일 뒤부터', () => {
    const n = { paydayNone: true, nextPayday: null, onboardedOn: '2026-11-01' };
    expect(pushReaskOpen({ ...n, today: '2026-11-07' })).toBe(false);
    expect(pushReaskOpen({ ...n, today: '2026-11-08' })).toBe(true);
  });
});
