import type { ReactNode } from 'react';
import { monthLineUrgent, type HomeMonthLine } from '@sweetwo/core';
import { Icon, Illustration, Sentences, type HubBoxRow } from '@sweetwo/ui';
import { sharedCopy } from '../../../shared/copy';
import { spoken } from '../../../shared/masked-text';
import { copy } from '../copy';

/**
 * H-15 월급 상자(19 ‘H-15 월급 상자’, 2026-11-17 홈을 메뉴 서랍과 같은 이름·순서로, 2026-11-18 줄마다 따로 이동):
 * 머리 “월급”(글자만, 누를 수 없음) + 줄 둘, 줄마다 오른쪽 값 뒤 ›. “이번 달 월급 체크” 줄 → W-02(날짜 없는 사람은 그 줄이
 * 예전 가던 곳, core line.to), “월급 계획 템플릿” 줄 → W-01(/salary/plan). 못 불러왔으면 첫 줄은 다시 읽음.
 * 줄 이름은 서랍과 똑같이. 값은 예전 홈 상자를 짧게 줄인 것:
 * 이번 달 월급 체크 = H-11 이번 달 한 줄(core pickMonthLine, 날짜 없는 사람은 H-13 기간) / 월급 계획 템플릿 = H-07.
 * 확인할 게 있으면(core monthLineUrgent) 첫 줄 값이 굵게. 화면 읽기 이름은 줄마다 “이름, 값 보조”
 */
export function H15SalaryBox({
  line,
  won,
  plan,
  progress,
  go,
  onRetry,
}: {
  line: HomeMonthLine;
  won: (v: number) => string;
  /** H-07 내용: 값(“미계획 200,000원”, 넘으면 “월급보다 300,000원 많아요”)과 보조. node = 보이는 값(금액만 빨강), value = 화면 읽기 글 */
  plan: { value?: string; sub?: string; node?: ReactNode };
  /** 이번 사이클 내 줄의 확인 진행(확인·건너뜀 ÷ 전체). 줄이 없으면 total 0 */
  progress?: { done: number; total: number };
  go: (box: 'salary_month' | 'salary_plan', to: string) => void;
  onRetry: () => void;
}) {
  const month = monthValue(line, won);
  const label = (name: string, v: { value?: string; sub?: string }) =>
    spoken(`${name}, ${[v.value, v.sub].filter(Boolean).join(' ')}`);
  // 2026-11-26 사용자 결정(‘빈 상태 A안’ 보충): 날짜 없는 사람의 기간 없음(첫 수입 전)은 이 줄만 빈 상태라
  // 값 대신 이름표 아래 회색 보조 버튼 “수입 입력하기”(→ W-20, 가는 곳 그대로)
  const periodEmpty = line.kind === 'period' && line.display === 'none';
  const rows: HubBoxRow[] = [
    {
      key: 'month',
      name: copy.rowMonth,
      // 2026-12-14 사용자 결정 “수입 체크·템플릿 앞 조그만 이모지는 지우고 이 영역 자체를 디자인틱하게”:
      // 줄 앞 20px 그림을 빼고 이 줄을 상자의 주인공으로(값 28/700 + 확인 진행 막대).
      // 단 **확인 목록이 있을 때만**(2026-12-14 사용자 제보 “월 수입 계획 세우기 글자가 너무 커다란데”):
      // 값이 개수·결과처럼 짧을 때는 크게, ‘월 수입 계획 세우기’처럼 다음 행동을 말하는 긴 값은 평소 크기로
      hero: !periodEmpty && (progress?.total ?? 0) > 0,
      progress:
        progress && progress.total > 0
          ? { ...progress, label: copy.checkCount(progress.done, progress.total) }
          : undefined,
      ...(periodEmpty ? { action: month.value } : month),
      alert: monthLineUrgent(line),
      label: label(copy.rowMonth, month),
      onClick: line.kind === 'error' ? onRetry : () => go('salary_month', line.to),
    },
    {
      key: 'plan',
      name: copy.rowPlan,
      value: plan.node ?? plan.value,
      sub: plan.sub,
      label: label(copy.rowPlan, plan),
      onClick: () => go('salary_plan', '/salary/plan'),
    },
  ];
  // 2026-12-14 사용자 결정(레퍼런스를 보고 “영역 자체를 큰 이미지 하나로 구성”): 엷은 색 판 위에
  // 제목 옆에 계획표를 함께 보는 고양이 둘, 그 아래 수입 체크·월 수입 계획 템플릿 카드.
  // 카드 값·이동은 예전 상자 줄 그대로(core pickMonthLine·H-07), 확인 진행 막대는 체크 카드 안에
  const monthRow = rows[0];
  const planRow = rows[1];

  return (
    <section className="hg-inchero hg-hub__wide" role="group" aria-label={copy.salaryBox}>
      <div className="hg-inchero__head">
        <h2 className="hg-inchero__title">
          <Sentences>{copy.heroTitle}</Sentences>
        </h2>
        <Illustration name="hero-income-cats" className="hg-inchero__art" />
      </div>
      <div className="hg-inchero__cards">
        {monthRow && <IncomeCard row={monthRow} progress={progress} />}
        {planRow && <IncomeCard row={planRow} />}
      </div>
    </section>
  );
}

/** 히어로 아래 흰 카드 하나(이름표 + ›, 값. 체크 카드는 확인 진행 막대까지) */
function IncomeCard({
  row,
  progress,
}: {
  row: HubBoxRow;
  progress?: { done: number; total: number };
}) {
  const pct =
    progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : null;
  return (
    <button type="button" className="hg-inccard" aria-label={row.label} onClick={row.onClick}>
      <span className="hg-inccard__body">
        <span className="hg-inccard__name">{row.name}</span>
        <span className="hg-inccard__val">{row.action ?? row.value}</span>
        {row.sub && <span className="hg-inccard__sub">{row.sub}</span>}
        {pct !== null && (
          <span className="hg-inccard__bar" aria-hidden="true">
            <span className="hg-inccard__fill" style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
      {/* ›는 카드 오른쪽 세로 가운데(2026-12-14 사용자 결정, 예전엔 이름표 옆 __head 안) */}
      <Icon name="chevron-right" size={16} className="hg-inccard__go" />
    </button>
  );
}

/** 이번 달 월급 체크 줄의 짧은 값(H-11 상태 → 한 마디). 늦은 확인이 있으면 보조로 “지난달 n개 남음” */
export function monthValue(
  line: HomeMonthLine,
  won: (v: number) => string,
): { value: string; sub?: string } {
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
      return { value: copy.emptyShort };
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
