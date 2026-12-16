import { fetchMoneyIns, fetchPastChecklists, qk } from '@sweetwo/api';
import { archiveRow, formatMonthDay, pastPeriods, todayKst } from '@sweetwo/core';
import {
  Button,
  EmptyState,
  ListRow,
  PageHeader,
  SkelRows,
  useSkeletonHold,
} from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { speakMasked } from '../../../shared/masked-text';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { baseDayOf, cycleName, useShownPayday } from '../cycle';
import { useChecklists, useMe, useSpace, useSplits } from '../data';
import { salaryPaths, togetherPaths } from '../paths';
import { lateLines, lateOpen } from './w-02-last-month';

// W-21 지난 달 모아보기(20 W-21, 2026-11-17 사용자 결정). 입구: 메뉴 서랍 ‘월급 › 지난 달 모아보기’ 하나(2026-11-18 W-02 머리 링크 없앰).
// 지난 사이클(월급날 기준 달)을 최근 것부터: 제목 “10월 25일 월급”, 보조 결과(“계획대로 됐어요” / “확인을 마쳤어요” / “확인할 항목 n건”)와
// 오른쪽 큰 숫자 = 그 달 모은 금액, 보조 둘째 줄 “계획한 월급 …”(그 달 줄 계획 합, 사이클 수입 스냅샷이 없어서). 줄 → W-02 지난 달 보기(`?cycle=`, 읽기 전용, 늦은 확인 규칙 그대로).
// 각자 엔진은 내 것만, 합쳐서는 공동 것. 날짜 없는 사람(확인 목록 없음)은 끝난 30일 기간별 수입 합(줄 → W-20b).
// 계산은 core `archiveRow`·`pastPeriods`(W-02 MonthBar와 같은 규칙).
export function W21MonthArchive() {
  const nav = useNavigate();
  const back = useBackOr(salaryPaths.checklist);
  const me = useMe();
  const space = useSpace();
  const lists = useChecklists();
  const splits = useSplits();
  const shownPayday = useShownPayday();
  const { masked } = useMask();
  const today = todayKst();
  const meId = me.data?.id;
  // 날짜 없는 사람은 공동 기준일이 없으면 확인 목록이 없어 기간 단위(20 W-02 ‘날짜 없는 사람은 W-02 없음’, 2026-11-30 늘 공동)
  const periodMode = !!me.data?.payday_none && (space.data?.joint_cycle_day ?? null) === null;
  const owner = null;
  const current = (lists.data ?? []).find((c) => c.owner_user_id === owner);
  const ready = !!me.data && !!space.data && lists.isSuccess;
  const past = useQuery({
    queryKey: qk.pastChecklists(owner, current?.cycle_start ?? today),
    queryFn: () => fetchPastChecklists(owner, current?.cycle_start ?? today),
    enabled: ready && !periodMode,
  });
  const ins = useQuery({
    queryKey: qk.moneyIns,
    queryFn: () => fetchMoneyIns(),
    enabled: ready && periodMode,
  });
  const periods = pastPeriods(
    (ins.data ?? []).filter((r) => r.owner_user_id === meId),
    today,
  );
  // 월급 계획이 없음 = W-02 빈 상태와 같은 기준(확인 목록에 들어갈 0원 아닌 줄이 없음, 2026-11-25)
  const hasPlan = (splits.data ?? [])
    .find((x) => x.owner_user_id === owner)
    ?.split_line.some((l) => l.in_checklist && l.amount > 0);
  // 2026-12-14 ADR 0014 결정 5(사용자 결정 ‘결산표는 지난 달 모아보기’): 확인을 끝낸 이번 사이클도
  // 맨 위에 보여 준다. 마지막 체크 뒤 바로 여기로 오는데 그 달이 없으면 결산표가 비어 보인다
  const closedNow =
    current && current.pay_check_line.length > 0 && !current.pay_check_line.some((l) => l.state === 'wait')
      ? current
      : undefined;
  const cycleRows = [...(closedNow ? [closedNow] : []), ...(past.data ?? [])];
  const rowCount = periodMode ? periods.length : cycleRows.length;
  const loaded = periodMode ? ins.isSuccess : past.isSuccess;
  const skel = useSkeletonHold(!me.data || !space.data);
  const sent = useRef(false);
  useEffect(() => {
    if (!loaded || sent.current) return;
    sent.current = true;
    track('month_archive_viewed', {
      kind: periodMode ? 'period' : 'cycle',
      rows: rowCount,
    });
  }, [loaded, periodMode, rowCount]);

  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  if (skel || !me.data || !space.data) return <LoadingFrame current="salary" sub="detail" />;
  const m = (v: number) => money(v, masked);
  const sp = space.data;
  const base = baseDayOf(me.data, sp);
  const failed = periodMode ? ins.isError && !ins.data : past.isError && !past.data;
  const retry = () => void (periodMode ? ins.refetch() : past.refetch());

  const row = (
    key: string,
    label: string,
    sub: React.ReactNode,
    value: number,
    onClick: () => void,
  ) => (
    <ListRow key={key} label={label} sub={sub} value={speakMasked(m(value))} onClick={onClick} />
  );

  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        title={copy.archiveTitle}
        backLabel={copy.back}
        backTo={copy.tabTitle}
        onBack={back}
      />
      {failed ? (
        <section className="hg-card hg-card--fill hg-stack" role="status">
          <p className="hg-card__meta">{copy.loadFailed}</p>
          <button
            type="button"
            className="hg-btn hg-btn--link"
            style={{ alignSelf: 'flex-start' }}
            onClick={retry}
          >
            {copy.retry}
          </button>
        </section>
      ) : !loaded ? (
        <SkelRows
          rows={[
            [120, 72],
            [96, 72],
          ]}
        />
      ) : rowCount === 0 ? (
        // 다음 행동(2026-11-25 사용자 확정): 월급 계획이 없으면 “월급 계획 세우기” → W-01, 있으면 제목만.
        // 화면 전체가 빈 상태라 아래 고정 주 버튼(2026-11-26 ‘빈 상태 A안’, W-02와 같음)
        <EmptyState
          list
          page
          actionPlacement="bottom"
          title={copy.archiveEmpty}
          action={
            splits.isSuccess && !hasPlan && !periodMode ? (
              <Button variant="primary" block onClick={() => nav(salaryPaths.plan)}>
                {copy.archiveEmptyPlan}
              </Button>
            ) : undefined
          }
        />
      ) : periodMode ? (
        <div className="hg-list">
          {periods.map((p) =>
            row(
              p.start,
              copy.archivePeriod(formatMonthDay(p.start), formatMonthDay(p.end)),
              copy.archivePeriodCount(p.count),
              p.received,
              () => nav(togetherPaths.moneyInList),
            ),
          )}
        </div>
      ) : (
        // 보조 한 줄은 줄 폭 끝까지(금액·› 아래까지) 써서 결과와 계획한 월급이 말줄임 없이 들어가게(2026-11-27, bundle.css ‘강약 기준 적용 2차’)
        <div className="hg-list hg-archive">
          {cycleRows.map((l) => {
            const late = lateOpen(l, today, base, shownPayday) ? lateLines(l).length : 0;
            const r = archiveRow({ lines: l.pay_check_line, lateCount: late });
            return row(
              l.id,
              cycleName(shownPayday(l.cycle_start)),
              // 보조 한 줄(2026-11-27 강약 기준 2차, 줄 높이 64): 결과 + “, ” + 계획한 월급. 기획서 두 문구를 쉼표로 이음 [확인 필요]
              <>
                {r.result === 'late'
                  ? copy.archiveResult.late(r.lateCount)
                  : copy.archiveResult[r.result]}
                {', '}
                {speakMasked(copy.archivePlanned(m(r.planned)))}
              </>,
              r.saved,
              () => nav(`${salaryPaths.checklist}?cycle=${l.id}`, { state: { from: 'archive' } }),
            );
          })}
        </div>
      )}
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
