import type { ReactNode } from 'react';
import { monthLineUrgent, type HomeMonthLine } from '@sweetwo/core';
import { Icon, Illustration } from '@sweetwo/ui';
import { sharedCopy } from '../../../shared/copy';
import { speakMasked, spoken } from '../../../shared/masked-text';
import { copy } from '../copy';

/** H-15 월 수입 합계와 두 이동 줄 */
export function H15SalaryBox({
  line,
  won,
  plan,
  title,
  income,
  tasks,
  hasTemplate,
  go,
  onRetry,
}: {
  line: HomeMonthLine;
  won: (v: number) => string;
  plan: { value?: string; sub?: string; node?: ReactNode };
  title: string;
  income?: string;
  tasks?: ReactNode;
  hasTemplate: boolean;
  go: (box: 'salary_month' | 'salary_plan', to: string) => void;
  onRetry: () => void;
}) {
  const month = monthValue(line, won);
  const disabled =
    line.kind === 'empty' || (line.kind !== 'error' && line.kind !== 'period' && !hasTemplate);
  return (
    <section className="hg-inchero hg-hub__wide" role="group" aria-label={copy.salaryBox}>
      <div className="hg-inchero__head">
        <h2 className="hg-inchero__title">
          {title}
          <span className="hg-inchero__income">
            {income?.endsWith('원') ? (
              <>
                {income.slice(0, -1)}
                <span>{income.slice(-1)}</span>
              </>
            ) : (
              speakMasked(income ?? '')
            )}
          </span>
        </h2>
        <Illustration name="hero-income-cats" className="hg-inchero__art" />
      </div>
      <div className="hg-inchero__cards">
        <IncomeRow
          name={copy.rowMonth}
          {...month}
          pending={monthLineUrgent(line)}
          disabled={disabled}
          onClick={line.kind === 'error' ? onRetry : () => go('salary_month', line.to)}
        />
        <IncomeRow
          name={copy.rowPlan}
          {...plan}
          onClick={() => go('salary_plan', '/salary/plan')}
        />
      </div>
      {tasks && <div className="hg-inchero__tasks">{tasks}</div>}
    </section>
  );
}

function IncomeRow({
  name,
  value,
  sub,
  node,
  pending,
  disabled,
  onClick,
}: {
  name: string;
  value?: string;
  sub?: string;
  node?: ReactNode;
  pending?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="hg-inccard"
      disabled={disabled}
      aria-label={spoken([name, [value, sub].filter(Boolean).join(' ')].filter(Boolean).join(', '))}
      onClick={onClick}
    >
      <span className="hg-inccard__name">{name}</span>
      <span className="hg-inccard__status">
        {value && (
          <span className="hg-inccard__val" data-pending={pending}>
            {node ?? speakMasked(value)}
          </span>
        )}
        {sub && <span className="hg-inccard__sub">{sub}</span>}
      </span>
      {!disabled && <Icon name="chevron-right" size={16} />}
    </button>
  );
}

/** 이번 달 월급 체크 줄의 짧은 값(H-11 상태 → 한 마디). 늦은 확인이 있으면 보조로 “지난달 n개 남음” */
export function monthValue(
  line: HomeMonthLine,
  won: (v: number) => string,
): { value?: string; sub?: string } {
  const late = 'late' in line && line.late > 0 ? copy.lateShort(line.late) : undefined;
  switch (line.kind) {
    case 'error':
      return { value: sharedCopy.errorTitle, sub: sharedCopy.retry };
    case 'first':
      return { value: copy.firstShort(line.date) };
    case 'review':
    case 'left':
    case 'payday':
      return {
        value: line.left > 0 ? copy.leftShort(line.left) : (late ?? ''),
        sub: line.left > 0 ? late : undefined,
      };
    case 'empty':
      // 줄이 하나도 없음: 확인을 마친 게 아니라 계획이 없는 것(2026-12-03 사용자 제보)
      return { sub: copy.emptyShort };
    case 'done':
      return { value: late ?? copy.doneShort(line.finish) };
    case 'period':
      if (line.display === 'bar')
        return {
          value: copy.periodBarShort(won(line.period.received), won(line.period.needed ?? 0)),
          sub: copy.periodBarSub,
        };
      if (line.display === 'early')
        return { value: copy.periodEarlyShort(won(line.period.received)) };
      if (line.display === 'gap') return { value: copy.periodGapShort(line.period.gapDays ?? 0) };
      return { value: copy.periodNoneShort };
  }
}
