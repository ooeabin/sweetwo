import { describe, expect, it } from 'vitest';
import {
  CARE_ART_KEYS,
  MONEY_ART_KEYS,
  careArtDefault,
  careArtKey,
  dayArt,
  dayTone,
  holidayStreakArtKey,
  holidayStreaks,
  streakLabel,
  streakSpan,
  streakOn,
  streaksInMonth,
  withStreakArt,
  isCareArtKey,
  monthSummary,
  moneyArtKey,
  weekIndexOf,
  sameHolidayName,
  scheduleArtKey,
  scheduleItems,
  streakName,
  type HolidayStreak,
} from './calendar-view';
import type { MoneyDate } from './calendar';

describe('경조사 그림 키', () => {
  it('Illustrations 10번의 12개', () => {
    expect(CARE_ART_KEYS).toHaveLength(16);
    expect(new Set(CARE_ART_KEYS).size).toBe(16);
  });
  it('이름 칩마다 기본값(Illustrations 10번 쓰는 곳)', () => {
    expect(careArtDefault('birthday')).toBe('cake');
    expect(careArtDefault('dating_anniversary')).toBe('heart');
    expect(careArtDefault('anniversary')).toBe('diamond');
    expect(careArtDefault('event')).toBe('gift');
    expect(careArtDefault('custom')).toBe('gift');
    expect(careArtDefault('parents_day')).toBe('gift');
    expect(careArtDefault('seollal')).toBe('gift');
    expect(careArtDefault('chuseok')).toBe('gift');
  });
  it('모르는 종류는 gift, 기본값은 모두 12개 안', () => {
    expect(careArtDefault('something_new')).toBe('gift');
    for (const k of ['birthday', 'anniversary', 'seollal', 'event', 'custom', 'x'])
      expect(isCareArtKey(careArtDefault(k))).toBe(true);
  });
  it('저장한 키가 12개 안이면 그것, 없거나 모르는 값이면 종류 기본값', () => {
    expect(careArtKey({ kind: 'birthday', art_key: 'baby' })).toBe('baby');
    expect(careArtKey({ kind: 'birthday', art_key: null })).toBe('cake');
    expect(careArtKey({ kind: 'event' })).toBe('gift');
    expect(careArtKey({ kind: 'birthday', art_key: 'wallet' })).toBe('cake');
  });
  it('금융 일정은 종류별 고정 4개, 확인 목록·자동 줄은 그림 없음', () => {
    expect(MONEY_ART_KEYS).toHaveLength(3);
    expect(moneyArtKey('payday')).toBe('wallet');
    expect(moneyArtKey('maturity')).toBe('vault');
    expect(moneyArtKey('goal')).toBe('flag-pennant');
    expect(moneyArtKey('review')).toBeNull();
  });
});

describe('달 요약 줄', () => {
  const c = (...b: number[]) => b.map((budget) => ({ budget }));
  it('경조사 수와 금액 메모 합', () => {
    expect(
      monthSummary({ filter: 'all', cares: c(300_000, 50_000, 500_000), moneyCount: 4 }),
    ).toEqual({ kind: 'care', count: 3, budget: 850_000 });
  });
  it('금액 메모가 하나도 없으면 금액 없음', () => {
    expect(monthSummary({ filter: 'care', cares: c(0, 0), moneyCount: 0 })).toEqual({
      kind: 'care',
      count: 2,
      budget: null,
    });
  });
  it('경조사 0개면 줄 없음(금융 일정이 있어도)', () => {
    expect(monthSummary({ filter: 'all', cares: [], moneyCount: 5 })).toBeNull();
  });
  it('금융 일정 필터는 금융 일정 수, 0개면 줄 없음', () => {
    expect(monthSummary({ filter: 'money', cares: c(100), moneyCount: 4 })).toEqual({
      kind: 'money',
      count: 4,
      budget: null,
    });
    expect(monthSummary({ filter: 'money', cares: c(100), moneyCount: 0 })).toBeNull();
  });
});

describe('칸 숫자 상태', () => {
  it('일정 있는 날은 일정 우선(지난 날이어도)', () => {
    expect(dayTone('2026-12-09', '2026-12-10', 1)).toBe('event');
    expect(dayTone('2026-12-12', '2026-12-10', 2)).toBe('event');
  });
  it('일정 없는 지난 날은 past, 오늘·앞 날은 plain', () => {
    expect(dayTone('2026-12-08', '2026-12-10', 0)).toBe('past');
    expect(dayTone('2026-12-10', '2026-12-10', 0)).toBe('plain');
    expect(dayTone('2026-12-11', '2026-12-10', 0)).toBe('plain');
  });
});

describe('칸 그림과 +n', () => {
  it('첫 일정 그림 + 나머지 개수', () => {
    expect(dayArt(['cake'])).toEqual({ first: 'cake', more: 0 });
    expect(dayArt(['wallet', 'cake'])).toEqual({ first: 'wallet', more: 1 });
    expect(dayArt(['cake', null, 'gift'])).toEqual({ first: 'cake', more: 2 });
  });
  it('일정이 없거나 첫 일정 그림이 없으면 없음', () => {
    expect(dayArt([])).toBeNull();
    expect(dayArt([null, 'cake'])).toBeNull();
  });
});

describe('한 주로 접기', () => {
  const dates = Array.from({ length: 35 }, (_, i) => `d${i}`);
  it('고른 날이 든 주 줄 번호', () => {
    expect(weekIndexOf(dates, 'd0')).toBe(0);
    expect(weekIndexOf(dates, 'd6')).toBe(0);
    expect(weekIndexOf(dates, 'd7')).toBe(1);
    expect(weekIndexOf(dates, 'd34')).toBe(4);
    expect(weekIndexOf(dates, 'none')).toBe(0);
  });
});

describe('공휴일 연휴(설·추석 포함 이어진 공휴일)', () => {
  const seol2027 = [
    { date: '2027-01-01', name: '신정' },
    { date: '2027-02-06', name: '설날 연휴' },
    { date: '2027-02-07', name: '설날' },
    { date: '2027-02-08', name: '설날 연휴' },
    { date: '2027-02-09', name: '대체공휴일(설날)' },
    { date: '2027-03-01', name: '삼일절' },
  ];
  it('2027 설 2월 6~9일, 대체공휴일 포함, 하루짜리 공휴일은 연휴 아님', () => {
    const s = holidayStreaks(seol2027);
    const st = s[0] as HolidayStreak;
    expect(s).toEqual([{ kind: 'seol', start: '2027-02-06', end: '2027-02-09' }]);
    expect(streakLabel(st)).toBe('설 연휴 6~9일');
    expect(streakSpan(st)).toBe('6~9일');
    expect(streakOn(s, '2027-02-09')).toEqual(s[0]);
    expect(streakOn(s, '2027-02-10')).toBeNull();
    expect(streakOn(s, '2027-01-01')).toBeNull();
  });
  it('달을 넘는 추석 연휴 라벨과 두 달 모두에 걸림', () => {
    const h = [
      { date: '2027-09-30', name: '추석 연휴' },
      { date: '2027-10-01', name: '추석' },
      { date: '2027-10-02', name: '추석 연휴' },
      { date: '2027-10-03', name: '개천절' },
    ];
    const s = holidayStreaks(h);
    const st = s[0] as HolidayStreak;
    // 개천절이 이어져 한 덩어리가 되면 연휴 끝이 3일
    expect(s).toEqual([{ kind: 'chuseok', start: '2027-09-30', end: '2027-10-03' }]);
    expect(streakLabel(st)).toBe('추석 연휴 9월 30일~10월 3일');
    expect(streaksInMonth(s, 2027, 9)).toHaveLength(1);
    expect(streaksInMonth(s, 2027, 10)).toHaveLength(1);
    expect(streaksInMonth(s, 2027, 11)).toHaveLength(0);
  });
  it('정렬되지 않은 입력, 설·추석이 없는 연휴, 같은 날짜 겹침', () => {
    expect(
      holidayStreaks([
        { date: '2027-05-05', name: '어린이날' },
        { date: '2027-05-06', name: '대체공휴일(어린이날)' },
      ]),
    ).toEqual([]);
    const s = holidayStreaks([
      { date: '2026-09-26', name: '추석 연휴' },
      { date: '2026-09-24', name: '추석 연휴' },
      { date: '2026-09-25', name: '추석' },
      { date: '2026-09-25', name: '추석' },
    ]);
    expect(s).toEqual([{ kind: 'chuseok', start: '2026-09-24', end: '2026-09-26' }]);
  });
  it('연휴 그림은 그 날의 첫 그림, 나머지는 +n', () => {
    expect(holidayStreakArtKey('seol')).toBe('holiday-seol');
    expect(holidayStreakArtKey('chuseok')).toBe('holiday-chuseok');
    expect(dayArt(withStreakArt(['cake'], 'holiday-seol'))).toEqual({
      first: 'holiday-seol',
      more: 1,
    });
    expect(dayArt(withStreakArt([], 'holiday-seol'))).toEqual({ first: 'holiday-seol', more: 0 });
    expect(dayArt(withStreakArt(['cake'], null))).toEqual({ first: 'cake', more: 0 });
  });
});

// 2026-12-31 사용자 결정 “캘린더에서 보이는 공휴일 등 모든 일정들이 ‘다가오는 일정’에 같이 보이는 게 좋을듯”:
// 달력 칸·그 날 시트·다가오는 일정이 같은 종류 집합(공휴일·기념일·연휴·경조사·월 수입날)을 한 함수로
describe('캘린더 일정 목록(scheduleItems)', () => {
  const holidays = [
    { date: '2027-01-01', name: '신정', kind: 'holiday' },
    { date: '2027-02-06', name: '설날 연휴', kind: 'holiday' },
    { date: '2027-02-07', name: '설날', kind: 'holiday' },
    { date: '2027-02-08', name: '설날 연휴', kind: 'holiday' },
    { date: '2027-02-09', name: '대체공휴일(설날)', kind: 'holiday' },
    { date: '2027-03-01', name: '삼일절', kind: 'holiday' },
    { date: '2027-05-08', name: '어버이날', kind: 'anniversary' },
  ];
  const mom = { name: '어머니 생신', kind: 'birthday', art_key: null };
  const cares = [{ date: '2027-02-20', care: mom }];
  const money: MoneyDate[] = [
    { date: '2027-01-25', kind: 'payday', name: '찬우' },
    { date: '2027-02-10', kind: 'payday', name: '예빈' },
    { date: '2027-02-22', kind: 'review', name: '' },
    { date: '2027-02-25', kind: 'payday', name: '찬우' },
  ];
  const brief = (xs: ReturnType<typeof scheduleItems<typeof mom>>) =>
    xs.map((x) => `${x.date} ${x.kind}`);

  it('다가오는 일정(60일, 연휴 묶음): 공휴일·연휴·경조사·월 수입날이 날짜순 한 목록, 확인 목록 안내는 없음', () => {
    const xs = scheduleItems({
      from: '2027-01-20',
      to: '2027-03-20',
      cares,
      money,
      holidays,
      groupStreaks: true,
    });
    expect(brief(xs)).toEqual([
      '2027-01-25 money',
      '2027-02-06 streak',
      '2027-02-10 money',
      '2027-02-20 care',
      '2027-02-25 money',
      '2027-03-01 holiday',
    ]);
    const streak = xs[1];
    expect(streak).toMatchObject({
      kind: 'streak',
      date: '2027-02-06',
      end: '2027-02-09',
      streak: { kind: 'seol', start: '2027-02-06', end: '2027-02-09' },
    });
    const last = xs[5];
    expect(last).toMatchObject({ kind: 'holiday', holiday: { name: '삼일절' }, streak: null });
    // 1월 1일(범위 앞)과 어버이날(범위 뒤)은 없음
    expect(xs.some((x) => x.kind === 'holiday' && x.holiday.name === '신정')).toBe(false);
  });
  it('기념일(쉬지 않는 날)도 공휴일 줄로 들어간다(kind 그대로 넘김)', () => {
    const xs = scheduleItems({
      from: '2027-05-01',
      to: '2027-05-31',
      cares: [],
      money: [],
      holidays,
      groupStreaks: true,
    });
    expect(xs).toEqual([
      {
        kind: 'holiday',
        date: '2027-05-08',
        holiday: { date: '2027-05-08', name: '어버이날', kind: 'anniversary' },
        streak: null,
      },
    ]);
  });
  it('오늘이 연휴 한가운데면 연휴 줄은 오늘 날짜로(끝날은 그대로)', () => {
    const xs = scheduleItems({
      from: '2027-02-08',
      to: '2027-02-28',
      cares: [],
      money: [],
      holidays,
      groupStreaks: true,
    });
    expect(xs[0]).toMatchObject({ kind: 'streak', date: '2027-02-08', end: '2027-02-09' });
    expect(xs).toHaveLength(1);
  });
  it('그 날 시트(하루, 묶지 않음): 연휴에 든 날은 날마다 공휴일 줄 + 연휴 정보, 같은 날 순서는 공휴일 → 경조사 → 금융 일정', () => {
    const seol = { name: '설날', kind: 'seollal' as const, art_key: null };
    const xs = scheduleItems({
      from: '2027-02-09',
      to: '2027-02-09',
      cares: [{ date: '2027-02-09', care: seol }],
      money: [{ date: '2027-02-09', kind: 'payday', name: '' }],
      holidays,
    });
    expect(xs.map((x) => x.kind)).toEqual(['holiday', 'care', 'money']);
    expect(xs[0]).toMatchObject({
      kind: 'holiday',
      holiday: { name: '대체공휴일(설날)' },
      streak: { kind: 'seol' },
    });
  });
  it('같은 날 같은 이름 경조사가 있으면 그 공휴일 줄은 숨김(“설날” = “설날”, 괄호 꼬리는 뺌)', () => {
    const seol = { name: '설날', kind: 'seollal', art_key: null };
    const xs = scheduleItems({
      from: '2027-02-07',
      to: '2027-02-07',
      cares: [{ date: '2027-02-07', care: seol }],
      money: [],
      holidays,
    });
    expect(xs.map((x) => x.kind)).toEqual(['care']);
    expect(sameHolidayName('설날', '대체공휴일(설날)')).toBe(false);
    expect(sameHolidayName('한글날', '한글날')).toBe(true);
    expect(sameHolidayName('개천절', '개천절(대체)')).toBe(true);
  });
  it('줄 앞 그림 키는 그림 키 표 한 곳: 연휴·연휴 속 공휴일은 연휴 그림, 공휴일은 이름 그림, 경조사·월 수입날은 제 표', () => {
    const streak: HolidayStreak = { kind: 'seol', start: '2027-02-06', end: '2027-02-09' };
    expect(scheduleArtKey({ kind: 'streak', date: '2027-02-06', end: '2027-02-09', streak })).toBe(
      'holiday-seol',
    );
    expect(
      scheduleArtKey({
        kind: 'holiday',
        date: '2027-02-09',
        holiday: { date: '2027-02-09', name: '대체공휴일(설날)' },
        streak,
      }),
    ).toBe('holiday-seol');
    expect(
      scheduleArtKey({
        kind: 'holiday',
        date: '2027-03-01',
        holiday: { date: '2027-03-01', name: '삼일절' },
        streak: null,
      }),
    ).toBe('holiday-national');
    expect(
      scheduleArtKey({
        kind: 'holiday',
        date: '2027-05-08',
        holiday: { date: '2027-05-08', name: '어버이날', kind: 'anniversary' },
        streak: null,
      }),
    ).toBe('flower-tulip');
    expect(scheduleArtKey({ kind: 'care', date: '2027-02-20', care: mom })).toBe('cake');
    expect(
      scheduleArtKey({
        kind: 'money',
        date: '2027-01-25',
        money: { date: '2027-01-25', kind: 'payday', name: '찬우' },
      }),
    ).toBe('wallet');
    expect(streakName('seol')).toBe('설');
    expect(streakName('chuseok')).toBe('추석');
  });
});
