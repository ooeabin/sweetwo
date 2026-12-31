import { firstChecklistDay, formatMonthDay, todayKst, weekdayIndex } from '@sweetwo/core';
import type { Me } from './data';

export interface FirstPayday {
  /** 알려 줄 날(앞당긴 날) “10월 23일” */
  label: string;
  /** 실제로 앞당겼을 때만: 원래 날(같은 달이면 “25일”, 다른 달이면 “11월 1일”)과 까닭(“일요일”·“토요일”·“공휴일”) */
  shifted: { from: string; reason: string } | null;
}

/**
 * 첫 수입일: 온보딩 O-55 문구(2026-12-10 O-60 없앰). 첫 확인 목록은 소급하지 않고 오늘 이후 처음 오는 월급날(07 3-1, core
 * firstChecklistStart와 같은 계산 firstChecklistDay). 월급이 없거나 날짜가 정해지지 않았으면 null.
 * shift = 월급날 앞당기기(07 1장, salary useShownPayday): 주말·공휴일이면 직전 영업일, 확인 목록이 생기는 날과 같게.
 * 앞당기기를 끄면 두 날이 같아 shifted는 null
 */
export function firstPayday(
  me: Pick<Me, 'monthly_income' | 'payday' | 'payday_last' | 'payday_none'> | null | undefined,
  now: Date = new Date(),
  shift?: (d: string) => string,
): FirstPayday | null {
  if (!me?.monthly_income || me.payday_none) return null;
  const base = me.payday_last ? ('last' as const) : me.payday;
  if (base == null) return null;
  const d = firstChecklistDay(todayKst(now), base, shift);
  if (!d) return null;
  if (d.date === d.base) return { label: formatMonthDay(d.date), shifted: null };
  const dow = weekdayIndex(d.base);
  const reason = dow === 6 ? '토요일' : dow === 0 ? '일요일' : '공휴일';
  const from =
    d.base.slice(0, 7) === d.date.slice(0, 7)
      ? `${Number(d.base.slice(8, 10))}일`
      : formatMonthDay(d.base);
  return { label: formatMonthDay(d.date), shifted: { from, reason } };
}
