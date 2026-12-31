import { businessDayOnOrBefore } from './calendar';
import { describe, expect, it } from 'vitest';
import {
  addMonthsToDate,
  canLateCheck,
  confirmableLines,
  confirmFinish,
  cycleOf,
  firstChecklistDay,
  firstChecklistStart,
  isConfirmed,
  lateCheckUntil,
  lineIsMine,
  reviewDue,
} from './pay-confirm';

it('오늘이 든 사이클과 첫 사이클(소급 없음, 07 3-1)', () => {
  expect(cycleOf('2026-11-13', 25)).toEqual({ start: '2026-10-25', end: '2026-11-24' });
  expect(cycleOf('2026-11-25', 25)).toEqual({ start: '2026-11-25', end: '2026-12-24' });
  expect(cycleOf('2027-02-28', 'last')).toEqual({ start: '2027-02-28', end: '2027-03-30' });
  // 11월 13일 온보딩 → 첫 목록 11월 25일. 그날 만들었으면 그날
  expect(firstChecklistStart('2026-11-13', 25)).toBe('2026-11-25');
  expect(firstChecklistStart('2026-11-25', 25)).toBe('2026-11-25');
  expect(firstChecklistStart('2026-11-26', 25)).toBe('2026-12-25');
  expect(firstChecklistStart('2026-11-13', null)).toBeNull();
});

it('월급날 앞당기기(07 1장, 서버 shifted_cycle_date·make_checklist와 같음, 2026-11-14 R3)', () => {
  // 월급날 10일. 2027-01-10은 일요일 → 1월 8일(금). 2027-02-10은 공휴일로 두면 설 연휴(6~9일) 앞 2월 5일(금)
  const holidays = new Set(['2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10']);
  const shift = (d: string) => businessDayOnOrBefore(d, holidays);
  // 1월 9일에 만든 월급 계획: 앞당긴 1월 8일은 지났으니 첫 목록은 2월 5일
  expect(firstChecklistStart('2027-01-09', 10, shift)).toBe('2027-02-05');
  expect(firstChecklistStart('2027-01-08', 10, shift)).toBe('2027-01-08');
  expect(firstChecklistStart('2027-01-09', 10)).toBe('2027-01-10');
  // 12월 10일 사이클(끝 1월 7일) → 다음 사이클 1월 8일 ~ 2월 4일
  expect(lateCheckUntil('2027-01-07', 10, shift)).toBe('2027-02-04');
  expect(canLateCheck('2027-02-04', '2027-01-07', 10, shift)).toBe(true);
  expect(canLateCheck('2027-02-05', '2027-01-07', 10, shift)).toBe(false);
});

it('첫 확인 목록 날의 원래 기준일(O-55 앞당김 안내, 2026-12-31): firstChecklistStart와 같은 날', () => {
  const holidays = new Set(['2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10']);
  const shift = (d: string) => businessDayOnOrBefore(d, holidays);
  // 앞당긴 1월 8일이 지났으면 다음 달 사이클의 기준일(2월 10일)과 앞당긴 날(2월 5일)
  expect(firstChecklistDay('2027-01-09', 10, shift)).toEqual({
    base: '2027-02-10',
    date: '2027-02-05',
  });
  expect(firstChecklistDay('2027-01-08', 10, shift)).toEqual({
    base: '2027-01-10',
    date: '2027-01-08',
  });
  // 앞당기기 끔: 두 날이 같음
  expect(firstChecklistDay('2027-01-09', 10)).toEqual({ base: '2027-01-10', date: '2027-01-10' });
  // 말일: 2027-02-28은 일요일 → 26일(금)
  expect(firstChecklistDay('2027-02-01', 'last', shift)).toEqual({
    base: '2027-02-28',
    date: '2027-02-26',
  });
  // 달 경계: 2026-11-01(일) → 10월 30일(금), 오늘(10/29)보다 뒤라 그 사이클. 10/31이면 앞당긴 날이 지나 12월
  expect(firstChecklistDay('2026-10-29', 1, shift)).toEqual({
    base: '2026-11-01',
    date: '2026-10-30',
  });
  expect(firstChecklistDay('2026-10-31', 1, shift)).toEqual({
    base: '2026-12-01',
    date: '2026-12-01',
  });
  expect(firstChecklistDay('2026-11-13', null)).toBeNull();
  for (const from of ['2027-01-09', '2027-01-08', '2027-02-01', '2026-10-29', '2026-10-31'])
    for (const b of [1, 10, 25, 31, 'last'] as const)
      expect(firstChecklistDay(from, b, shift)?.date).toBe(firstChecklistStart(from, b, shift));
});

it('늦은 확인(서버 late_check_until, 07 4장): 그다음 사이클 끝까지', () => {
  // 10월 25일 사이클(끝 11월 24일) → 다음 사이클 11월 25일 ~ 12월 24일
  expect(lateCheckUntil('2026-11-24', 25)).toBe('2026-12-24');
  expect(canLateCheck('2026-12-24', '2026-11-24', 25)).toBe(true);
  expect(canLateCheck('2026-12-25', '2026-11-24', 25)).toBe(false);
  expect(canLateCheck('2026-11-24', '2026-11-24', 25)).toBe(false);
  // 말일 월급: 1월 31일 사이클(끝 2월 27일) → 2월 28일 ~ 3월 30일
  expect(lateCheckUntil('2027-02-27', 'last')).toBe('2027-03-30');
  // 날짜 없음으로 바꿈: 다음 시작 + 1달 − 1일
  expect(lateCheckUntil('2026-11-24', null)).toBe('2026-12-24');
  expect(addMonthsToDate('2027-01-31', 1)).toBe('2027-02-28');
});

describe('손 줄과 확인 끝(07 7장)', () => {
  // 2026-12-02 자동 줄을 없앰: 확인 목록의 모든 줄을 사람이 확인한다
  const lines = [
    { state: 'wait', kind: 'saving' },
    { state: 'wait', kind: 'fixed' },
  ];
  it('줄이 모두 끝나야 확인 끝', () => {
    expect(isConfirmed(lines)).toBe(false);
    expect(isConfirmed([{ state: 'checked' }])).toBe(true);
    expect(isConfirmed([])).toBe(true);
    expect(confirmFinish([{ state: 'checked' }, { state: 'checked' }])).toBe('all');
    expect(confirmFinish([{ state: 'checked' }, { state: 'skipped' }])).toBe('mixed');
    expect(confirmFinish(lines)).toBeNull();
  });
  it('월급 전 확인은 줄이 남았을 때만', () => {
    expect(reviewDue('2026-11-22', '2026-11-24', lines)).toBe(true);
    expect(reviewDue('2026-11-22', '2026-11-24', [{ state: 'checked' }])).toBe(false);
    expect(reviewDue('2026-11-21', '2026-11-24', lines)).toBe(false);
  });
});

it('“모두 계획대로 됐어요” 권한(confirm_payday = 서버 pay_line_mine): 옛 각자 목록은 주인만, 공동 목록은 ‘같이’ 줄과 내 몫 줄', () => {
  const lines = [
    { state: 'wait', kind: 'saving', user_id: null },
    { state: 'wait', kind: 'allowance', user_id: 'y' },
    { state: 'wait', kind: 'allowance', user_id: 'c' },
    { state: 'wait', kind: 'custom', user_id: 'y' },
    { state: 'wait', kind: 'custom', user_id: null },
  ];
  expect(confirmableLines(lines, { ownerId: 'y', meId: 'c' })).toEqual([]);
  expect(confirmableLines(lines, { ownerId: 'c', meId: 'c' })).toHaveLength(5);
  expect(confirmableLines(lines, { ownerId: null, meId: 'c' }).map((l) => l.user_id)).toEqual([
    null,
    'c',
    null,
  ]);
  expect(
    lineIsMine({ state: 'wait', kind: 'custom', user_id: 'y' }, { ownerId: null, meId: 'y' }),
  ).toBe(true);
});

it('주 버튼 기준(2026-11-19): 남은(wait) 줄이 있을 때만, 건너뜀(서버가 닫은 줄 포함)만 남으면 없음', () => {
  const o = { ownerId: 'c', meId: 'c' };
  expect(
    confirmableLines([{ state: 'skipped' }, { state: 'skipped' }, { state: 'checked' }], o),
  ).toEqual([]);
  expect(confirmableLines([{ state: 'skipped' }, { state: 'wait' }], o)).toHaveLength(1);
});
