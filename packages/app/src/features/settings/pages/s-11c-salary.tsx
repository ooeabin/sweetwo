import {
  salaryChangeKeys,
  SalaryChangeBlocked,
  scheduleSalaryChange,
  updateMe,
} from '@sweetwo/api';
import {
  formatYm,
  quickChips,
  salaryChangeImmediate,
  salaryChangeInput,
  salaryChangeMonthsAhead,
  todayKst,
} from '@sweetwo/core';
import {
  Chip,
  FormAmount,
  FormScreen,
  FormSection,
  PaydayPicker,
  QuestionSkeleton,
  Toggle,
  YearMonthField,
  YearMonthSheet,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm } from '../../../shared/confirm';
import { changeBand, track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

type Day = number | 'last';

/** 'YYYY-MM' 다음 달 */
const nextMonth = (ym: string) => {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
const ymOf = (ym: string) => ({ y: Number(ym.slice(0, 4)), m: Number(ym.slice(5, 7)) });

// S-11c 내 월급(O-31과 같음, 25 ‘S-11c 날짜를 정한 월급 변경’ v2.2). 본인만.
// 한 화면: ‘월 실수령액’(금액 + 매달 달라요) + ‘월 수입일’. 저장된 값과 같으면 ‘저장하기’ 꺼짐(2026-12-30).
// 금액이 바뀌면 “이 금액을 언제부터 적용할까요?”(칩 ‘이번 달(n월)’ ‘다음 달(n월)’ ‘직접 선택’ → 연·월 시트)
// + 토글 ‘종료월 지정’ → 끝 달 한 줄
// → schedule_salary_change(이번 사이클이면 서버가 바로 적용, 미래면 예약. 예약은 S-11 월급 줄 아래 회색 + ‘취소’).
// 월급날·매달 달라요만 바뀌면 바로 저장. 되돌리기 Toast는 없음(2026-12-04).
export function S11cSalary() {
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const back = useBackOr('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [amount, setAmount] = useState<number | null | undefined>(undefined);
  const [variable, setVariable] = useState<boolean | undefined>(undefined);
  const [day, setDay] = useState<Day | null | undefined>(undefined);
  const thisMonth = todayKst().slice(0, 7);
  const [from, setFrom] = useState(thisMonth);
  const [hasUntil, setHasUntil] = useState(false);
  const [until, setUntil] = useState<string | null>(null);
  // ‘직접 선택’ 칩이 여는 연·월 시트(앱 공통 YearMonthSheet)
  const [pickFrom, setPickFrom] = useState(false);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.me || !d.space) return <QuestionSkeleton />;
  const me = d.me;
  const value = amount === undefined ? (me.monthly_income ?? null) : amount;
  const isVariable = variable ?? me.income_variable ?? false;
  const savedDay: Day | null = me.payday_last ? 'last' : (me.payday ?? null);
  const payday = day === undefined ? savedDay : day;
  const valid = value !== null && value >= 0 && (value === 0 || payday !== null);
  const amountChanged = value !== null && value !== (me.monthly_income ?? 0);
  // 2026-12-30 사용자 승인: 저장된 값과 같으면 ‘저장하기’ 꺼짐(입력했다가 되돌려도 꺼짐)
  const dirty = amountChanged || isVariable !== !!me.income_variable || payday !== savedDay;
  const nextM = nextMonth(thisMonth);
  const fromCustom = from !== thisMonth && from !== nextM;
  const thisYear = Number(thisMonth.slice(0, 4));
  const refresh = () =>
    Promise.all(salaryChangeKeys.map((k) => qc.invalidateQueries({ queryKey: k })));

  const checked = salaryChangeInput(thisMonth).safeParse({
    amount: value ?? 0,
    from,
    until: hasUntil ? until : null,
  });
  const fromErr = checked.success
    ? undefined
    : checked.error.issues.some((i) => i.path[0] === 'from')
      ? copy.fromPast
      : undefined;
  const untilErr =
    !checked.success && checked.error.issues.some((i) => i.path[0] === 'until')
      ? copy.untilBefore
      : undefined;

  /** 월급날·매달 달라요(금액 말고) 저장. 바뀐 게 없으면 아무것도 안 함 */
  const saveFacts = async (income: number, dd: Day | null) => {
    const patch = {
      income_variable: income > 0 && isVariable,
      payday: income > 0 && typeof dd === 'number' ? dd : income > 0 ? null : me.payday,
      payday_last: income > 0 ? dd === 'last' : me.payday_last,
    };
    if (
      patch.income_variable === !!me.income_variable &&
      patch.payday === me.payday &&
      patch.payday_last === !!me.payday_last
    )
      return null;
    const before = {
      income_variable: me.income_variable,
      payday: me.payday,
      payday_last: me.payday_last,
    };
    await updateMe(patch);
    const dayNum = (n: number | null, last: boolean) => (last ? 31 : (n ?? 0));
    const fromDay = dayNum(me.payday, !!me.payday_last);
    const toDay = dayNum(patch.payday, patch.payday_last);
    if (fromDay !== toDay)
      track('fact_value_changed', {
        field: 'payday',
        change_band: changeBand(fromDay, toDay),
        source_screen: 'S-11c',
      });
    return before;
  };

  const save = async () => {
    if (saving || !valid || !dirty || value === null) return;
    if (amountChanged && !checked.success) return;
    setSaving(true);
    try {
      const before = await saveFacts(value, payday);
      if (!amountChanged) {
        await refresh();
        // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장(되돌리기 Toast 없앰)
        if (before) toast(copy.salarySaved);
        return exit();
      }
      const old = me.monthly_income ?? 0;
      const untilM = hasUntil ? until : null;
      await scheduleSalaryChange({ amount: value, from, until: untilM });
      track('salary_change_scheduled', {
        months_ahead: salaryChangeMonthsAhead(thisMonth, from),
        has_until: !!untilM,
      });
      await refresh();
      const now = salaryChangeImmediate(
        { effective_from: `${from}-01` },
        payday === null ? null : payday,
        todayKst(),
      );
      if (now) {
        // 32 4-5 fact_value_changed(2026-11-12 S11-06)
        track('fact_value_changed', {
          field: 'income',
          change_band: changeBand(old, value),
          source_screen: 'S-11c',
        });
        toast(copy.salarySaved);
      } else {
        const { y, m } = ymOf(from);
        toast(copy.salaryScheduledToast(y, m));
      }
      exit();
    } catch (e) {
      toast(
        e instanceof SalaryChangeBlocked && e.reason === 'bad_month' ? copy.fromPast : copy.failed,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FormScreen
        title={copy.mySalary}
        onBack={() =>
          leaveAsk.tryLeave(
            amount !== undefined || variable !== undefined || day !== undefined,
            back,
          )
        }
        primary={{
          label: copy.save,
          disabled: !valid || !dirty || (amountChanged && !checked.success),
          loading: saving,
        }}
        onSubmit={() => void save()}
      >
        {/* 2026-12-08 사용자 결정: ‘지금은 월급이 없어요’ 글자 버튼은 없앰 — 0원을 바로 입력하면 된다 */}
        <FormSection title={copy.salaryTitle}>
          <FormAmount
            label={copy.salaryQ}
            sheetTitle={copy.salaryQ}
            value={value}
            onChange={setAmount}
            quick={quickChips.small.slice(1)}
          />
          <button
            type="button"
            role="checkbox"
            aria-checked={isVariable}
            className="hg-consent__check"
            onClick={() => setVariable(!isVariable)}
          >
            <span className={isVariable ? 'hg-checkbox is-on' : 'hg-checkbox'} aria-hidden="true" />
            <span className="hg-consent__label">{copy.variable}</span>
          </button>
        </FormSection>
        <FormSection title={copy.paydayTitle}>
          <PaydayPicker
            label={copy.payday}
            value={payday}
            onChange={setDay}
            lastLabel={copy.lastDay}
            customLabel={copy.paydayCustom}
            rangeError={copy.paydayRange}
            hint={copy.paydayShortMonth}
          />
        </FormSection>
        {/* 금액을 바꿨을 때만: 언제부터(2026-11-24 한 화면, 예전 두 번째 질문).
            2026-12-30 사용자 승인: 칩 셋(이번 달·다음 달은 KST 오늘 기준 달 이름, ‘직접 선택’은 연·월 시트를 열고
            고른 달이 그 뒤면 칩에 “2027년 1월”), 칩과 겹치던 연·월 한 줄은 없앰 */}
        {amountChanged && (
          <FormSection title={copy.fromQ}>
            <div className="hg-form__chips" role="group" aria-label={copy.fromLabel}>
              <Chip small selected={from === thisMonth} onClick={() => setFrom(thisMonth)}>
                {copy.fromThis(ymOf(thisMonth).m)}
              </Chip>
              <Chip small selected={from === nextM} onClick={() => setFrom(nextM)}>
                {copy.fromNext(ymOf(nextM).m)}
              </Chip>
              <Chip small selected={fromCustom} onClick={() => setPickFrom(true)}>
                {fromCustom ? formatYm(from) : copy.fromCustom}
              </Chip>
            </div>
            {fromErr && (
              <span className="hg-help is-error" role="alert">
                {fromErr}
              </span>
            )}
            {pickFrom && (
              <YearMonthSheet
                title={copy.fromLabel}
                y={ymOf(from).y}
                m={ymOf(from).m}
                minYear={thisYear}
                maxYear={thisYear + 5}
                onClose={() => setPickFrom(false)}
                onDone={(y, m) => {
                  setFrom(`${y}-${String(m).padStart(2, '0')}`);
                  setPickFrom(false);
                }}
              />
            )}
            <Toggle
              label={copy.untilQ}
              checked={hasUntil}
              onChange={(on) => {
                setHasUntil(on);
                if (on && !until) setUntil(from);
              }}
            />
            {hasUntil && (
              <YearMonthField
                label={copy.untilLabel}
                value={until ?? from}
                onChange={setUntil}
                minYear={thisYear}
                maxYear={thisYear + 5}
                error={untilErr}
              />
            )}
          </FormSection>
        )}
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
