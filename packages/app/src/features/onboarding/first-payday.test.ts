import { businessDayOnOrBefore } from '@sweetwo/core';
import { describe, expect, it } from 'vitest';
import { firstPayday } from './first-payday';

// O-55 첫 수입일(2026-11-16 5차 검토 B2): 앞당기기(07 1장)를 반영.
// 2026-12-31: 실제로 앞당겼을 때만 원래 날과 까닭(“25일이 일요일이라 앞당겨 알려 드려요”)
describe('firstPayday', () => {
  const me = { monthly_income: 3_000_000, payday: 25, payday_last: false, payday_none: false };
  const now = new Date('2026-12-10T03:00:00Z');
  const shift = (d: string) => businessDayOnOrBefore(d, new Set(['2026-12-25']));
  it('앞당기지 않으면(설정 끔) 원래 날, 안내 없음', () =>
    expect(firstPayday(me, now)).toEqual({ label: '12월 25일', shifted: null }));
  it('평일 공휴일이면 직전 영업일 + 까닭 ‘공휴일’', () =>
    expect(firstPayday(me, now, shift)).toEqual({
      label: '12월 24일',
      shifted: { from: '25일', reason: '공휴일' },
    }));
  it('일요일이면 직전 금요일(2027-04-25 일 → 23일)', () =>
    expect(firstPayday(me, new Date('2027-04-10T03:00:00Z'), shift)).toEqual({
      label: '4월 23일',
      shifted: { from: '25일', reason: '일요일' },
    }));
  it('토요일이면 직전 금요일(2026-10-10 토 → 9일 금)', () =>
    expect(firstPayday({ ...me, payday: 10 }, new Date('2026-10-01T03:00:00Z'), shift)).toEqual({
      label: '10월 9일',
      shifted: { from: '10일', reason: '토요일' },
    }));
  it('주말·공휴일이 아니면 안내 없음', () =>
    expect(firstPayday({ ...me, payday: 15 }, now, shift)).toEqual({
      label: '12월 15일',
      shifted: null,
    }));
  it('원래 날이 다른 달이면 달까지(2026-11-01 일 → 10월 30일)', () =>
    expect(firstPayday({ ...me, payday: 1 }, new Date('2026-10-29T03:00:00Z'), shift)).toEqual({
      label: '10월 30일',
      shifted: { from: '11월 1일', reason: '일요일' },
    }));
  it('앞당긴 날이 오늘보다 앞이면 다음 달(10/31 → 12월 1일 화, 안내 없음)', () =>
    expect(firstPayday({ ...me, payday: 1 }, new Date('2026-10-31T03:00:00Z'), shift)).toEqual({
      label: '12월 1일',
      shifted: null,
    }));
  it('말일: 2027-02-28 일 → 26일', () =>
    expect(
      firstPayday(
        { ...me, payday: null, payday_last: true },
        new Date('2027-02-01T03:00:00Z'),
        shift,
      ),
    ).toEqual({ label: '2월 26일', shifted: { from: '28일', reason: '일요일' } }));
  it('날짜 없음·월 수입 없음은 null', () => {
    expect(firstPayday({ ...me, payday_none: true }, now, shift)).toBeNull();
    expect(firstPayday({ ...me, monthly_income: 0 }, now, shift)).toBeNull();
  });
});
