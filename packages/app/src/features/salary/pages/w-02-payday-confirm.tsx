import {
  fetchMoneyInPeriod,
  fetchMoneyIns,
  fetchPastChecklists,
  isOnline,
  qk,
  saveSplit,
  type PayChecklist,
  type PayCheckLine,
} from '@sweetwo/api';
import {
  activePlanTemplate,
  chipCounts,
  lineIsMine,
  lineOwnerSide,
  doneState,
  foldText,
  heroMeta,
  joinLineNote,
  periodFillPct,
  periodNeeded,
  savedSum,
  savingLineNote,
  checkLinesFor,
  type CheckChip,
  kstDateOf,
  todayKst,
} from '@sweetwo/core';
import {
  BottomSheet,
  Button,
  GuideEmpty,
  Icon,
  IconButton,
  Modal,
  PageHeader,
  ReceiptRows,
  LineTabs,
  SectionHeader,
  TransferRow,
  useSkeletonHold,
} from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { spoken } from '../../../shared/masked-text';
import { watchAd } from '../../../shared/ads';
import { toast } from '../../../shared/toast';
import { MainFrame } from '../../frame';
import { CheckLine, checkToast, goalLineName, isPast, lineName } from '../check-line';
import { copy } from '../copy';
import {
  autoDayText,
  baseDayOf,
  cycleName,
  firstPaydayOf,
  receiptAutoNote,
  useShownPayday,
} from '../cycle';
import {
  useChangedLines,
  useCheck,
  useChecklists,
  useGoals,
  useMe,
  usePartner,
  useSpace,
  useSplits,
  useSplitWrite,
} from '../data';
import { incomeOf, MonthHero, ShareLink } from '../month-parts';
import { salaryPaths, savingListPath, savingPaths, togetherPaths } from '../paths';
import { IncomeLine } from '../money-in-rows';
import { SalaryLoadError, SalaryLoading, useSalaryTitle } from '../salary-tab';
import { useSavingItems } from '../saving';
import { AchieveWatch } from '../saving-parts';
import { LastMonthNote, lateLines, lateOpen } from './w-02-last-month';
import { W02aOtherAmount } from './w-02a-other-amount';
import { useBackOr } from '../../../shared/back-or';

// W-02 월급날 확인(20 ‘월급 탭 v2.2’ W-02, ADR 0009 결정 2) = 월급 탭 첫 화면 ‘이번 달’.
// 날짜 → 월급 금액 → 상태 탭 → 확인할 줄 → 수입 한 줄.
// 줄 시트에서 ‘계획대로 했어요’ / ‘다른 금액으로 했어요’ / ‘이번 달은 건너뛸게요’를 고른다.
// ‹ › 지난 달(늦은 확인은 다음 사이클 끝까지, w-02-last-month). `?cycle=id`·`?cycle=last`면 그 지난 달.
// 각자 + 연결이면 사람 탭(파트너 탭은 보기만). 첫 확인 목록 전(소급 없음)은 “11월 25일 첫 월급날에 확인해요”,
// 날짜 없는 사람은 확인 목록 없이 H-13 기간 한 줄 + 저금 목록.
export function W02PaydayConfirm() {
  const nav = useNavigate();
  const me = useMe();
  const space = useSpace();
  const goals = useGoals();
  const partner = usePartner();
  const lists = useChecklists();
  const [params, setParams] = useSearchParams();
  const loc = useLocation();
  const [ago, setAgo] = useState(0);
  const [hidden, setHidden] = useState<string | null>(null);
  const [madeHidden, setMadeHidden] = useState<string | null>(null);
  const [chip, setChip] = useState<CheckChip>('all');
  // 이번 체크로 그 달 결산이 끝났음(ADR 0014 결정 4): 안내 → ‘결산표 보기’ → 광고 → W-21
  const [closed, setClosed] = useState(false);
  const [pickDate, setPickDate] = useState(false);
  const cycleParam = params.get('cycle');
  // W-21 지난 달 모아보기에서 열었으면(2026-11-17): 머리는 ‹ 지난 달 모아보기(뒤로 = 모아보기), 구간 탭 없음
  const fromArchive = (loc.state as { from?: string } | null)?.from === 'archive';
  const title = useSalaryTitle('month');
  const splits = useSplits();
  // ‹·닫기는 온 곳으로. 바로 열렸으면(지난 사이클 주소·알림) 지난 달 모아보기로(shared/back-or.ts)
  const goBack = useBackOr(salaryPaths.archive);
  const skel = useSkeletonHold(
    !me.data || !space.data || !goals.data || lists.isLoading,
  );
  const shownPayday = useShownPayday();
  const saving = useSavingItems();
  const { masked } = useMask();
  const check = useCheck('w02');
  const write = useSplitWrite();
  const [making, setMaking] = useState(false);
  const today = todayKst();
  const paydayNone = !!me.data?.payday_none;
  const period = useQuery({
    queryKey: qk.moneyInPeriod(today),
    queryFn: () => fetchMoneyInPeriod(today),
    enabled: paydayNone,
  });

  const ins = useQuery({
    queryKey: qk.moneyIns,
    queryFn: () => fetchMoneyIns(),
    enabled: paydayNone,
  });

  const meId = me.data?.id;
  const all = lists.data ?? [];
  // 공동 확인 목록 하나(2026-11-30 ADR 0011, 사람 탭 없음)
  const list: PayChecklist | undefined = all.find((c) => c.owner_user_id === null);
  const owner = null;
  const past = useQuery({
    queryKey: qk.pastChecklists(owner, list?.cycle_start ?? today),
    queryFn: () => fetchPastChecklists(owner, list?.cycle_start ?? today),
    enabled: !!list,
  });

  // `?cycle=`(W-05 기간 밖·끝난 사이클, 홈 H-11 늦은 확인 `last`): 그 지난 달을 한 번 열고 주소에서 뺌
  const opened = useRef(false);
  useEffect(() => {
    if (!cycleParam || opened.current || !past.data) return;
    opened.current = true;
    const i = cycleParam === 'last' ? 0 : past.data.findIndex((c) => c.id === cycleParam);
    if (i >= 0 && past.data.length > i) setAgo(i + 1);
    const next = new URLSearchParams(params);
    next.delete('cycle');
    setParams(next, { replace: true, state: loc.state });
  }, [cycleParam, past.data, params, setParams, loc.state]);
  const changed = useChangedLines(ago === 0 ? list?.pay_check_line : undefined);

  const loads = [me, space, goals, lists];
  if (loads.some((q) => q.isError && !q.data))
    return (
      <SalaryLoadError
        value="month"
        onRetry={() => {
          for (const q of loads) if (!q.data) void q.refetch();
        }}
      />
    );
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  if (skel || !me.data || !space.data || !goals.data) return <SalaryLoading value="month" />;
  const sp = space.data;
  const personName = (id: string | null) =>
    id === meId ? (me.data?.nickname ?? '') : (partner.data?.nickname ?? null);
  const goalName = goalLineName(goals.data);

  // W-02a 다른 금액(기록 상태 other). 체크 안 한 줄·건너뛴 줄, 자동 줄은 자동 확인 뒤에도(20 W-02 5번)
  const shownList = ago > 0 ? (past.data?.[ago - 1] ?? list) : list;
  const otherId = (loc.state as { other?: string } | null)?.other;
  const other = otherId
    ? shownList?.pay_check_line.find((l) => l.id === otherId && (l.state !== 'checked' || l.auto))
    : undefined;
  if (other)
    return (
      <W02aOtherAmount
        line={other}
        name={lineName(other, goalName)}
        goalName={other.kind === 'saving' ? goalName(other.goal_id) : undefined}
        personName={personName}
        entry="w02"
        onClose={goBack}
      />
    );

  // 수입 기본값(프로필 월급)은 W-20b 맨 위로 옮김(2026-11-23 바탕 기준). W-02는 한 줄 IncomeLine만
  const meIncome = me.data.monthly_income ?? 0;
  // 첫 월 수입 계획 템플릿: 빈 템플릿을 그 자리에서 만들고 그 영수증(W-01)으로 간다.
  // 2026-12-14 사용자 결정 “추천 템플릿의 개념은 없애는 게 나을 듯, 오히려 더 헷갈린다”:
  // 2026-12-07 ADR 0013 결정 3의 ‘추천값으로 시작하기 / 직접 만들게요’ 두 갈래를 버튼 하나로.
  // (예전 ‘조용히 자동 생성’(useEnsureSplit)은 2026-12-07에 없앴다)
  const startPlan = () => {
    if (making) return;
    if (sp.couple_state === 'unlink_pending') {
      toast(copy.splitPending);
      return;
    }
    if (!isOnline()) {
      toast(sharedCopy.needOnline);
      return;
    }
    // 이미 줄이 있는 월급 계획 템플릿이 있으면(첫 월급날 전 미리 보기 등 드문 경우) 덮어쓰지 않고 그 영수증으로
    const joints = splits.data?.filter((x) => x.owner_user_id === null) ?? [];
    const active = activePlanTemplate(joints);
    if (active && active.split_line.length > 0) {
      nav(salaryPaths.planOf(active.id), { state: { from: 'month' } });
      return;
    }
    setMaking(true);
    // write()는 finally에서 splits를 새로 읽은 뒤에야 끝나므로, 이동은 그 뒤에(W-01이 새 템플릿을 바로 보게)
    write(async () => {
      const id = await saveSplit([]);
      track('plan_template_added', { source: 'empty', count: 1 });
      return id;
    })
      .then((id) => nav(salaryPaths.planOf(id), { state: { from: 'month' } }))
      .catch(() => toast(sharedCopy.saveFailed))
      .finally(() => setMaking(false));
  };
  const emptyPlan = (tag: ReactNode) => (
    <EmptyPlan tag={tag} busy={making} onStart={() => startPlan()} />
  );
  const page = { title };
  const frame = (body: ReactNode, paper = false) => (
    <MainFrame
      current="salary"
      tone={paper ? 'alt' : undefined}
      sub={fromArchive ? 'detail' : undefined}
      page={fromArchive ? undefined : page}
      columns={[
        <div key="l" className="hg-stack">
          {fromArchive ? (
            <PageHeader
              title={copy.archiveTitle}
              backLabel={copy.back}
              backTo={copy.archiveTitle}
              onBack={goBack}
            />
          ) : null}
          <div className={paper ? 'hg-page hg-w02page' : 'hg-page'}>{body}</div>
        </div>,
      ]}
    />
  );
  const base = baseDayOf(me.data, sp);
  const mySplit = (splits.data ?? []).find((x) => x.owner_user_id === null);
  // 날짜 없는 사람(07 6장, 2026-11-19 사용자 결정: 같은 개편 모양): 날짜 알약 “11월 1일 ~ 11월 30일”(30일 기간, 기간이 없으면 이달)
  // → 큰 금액(이 기간 수입 합) + “월급 계획 350만 원 중” + 중립 막대 → 수입 상자 → 저축·투자 목록(월급 계획 템플릿 보조 줄 규칙)
  if (paydayNone && !list) {
    const pd = period.data;
    const inPeriod =
      !!pd && (pd.status === 'early' || pd.status === 'bar') && !!pd.start && !!pd.end;
    const monthFrom = `${today.slice(0, 8)}01`;
    const monthTo = `${today.slice(0, 8)}${String(new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')}`;
    const from = inPeriod && pd?.start ? pd.start : monthFrom;
    const to = inPeriod && pd?.end ? pd.end : monthTo;
    // 기간이 있으면 홈 H-13과 같은 서버 값(수입 합, 월급 계획 합), 없으면 이달 기록과 지금 월급 계획 합
    const got =
      inPeriod && pd
        ? pd.received
        : (ins.data ?? [])
            .filter((r) => r.owner_user_id === meId && r.received_on >= from && r.received_on <= to)
            .reduce((sum, r) => sum + r.amount, 0);
    const needed =
      inPeriod && pd?.needed != null ? pd.needed : periodNeeded(mySplit?.split_line ?? []);
    const pct = periodFillPct(got, needed);
    const mine = (mySplit?.split_line ?? [])
      .filter((l) => l.kind === 'saving' && l.goal_id)
      .sort((x, y) => x.sort - y.sort);
    const rows = saving.ready
      ? mine.flatMap((l) => {
          const si = saving.byId(l.goal_id ?? '');
          if (!si || si.owner === 'partner') return [];
          const won = (v: number) => money(v, masked);
          return [
            {
              id: l.id,
              name: si.goal.name,
              amount: won(l.amount),
              label: spoken(copy.rowLabel(si.goal.name, won(l.amount))),
              note: joinLineNote(receiptAutoNote(l, null, true), [
                savingLineNote(
                  {
                    saved: si.saved,
                    target: si.target,
                    pct: si.pct,
                    achieved: si.state === 'achieved',
                  },
                  won,
                ),
              ]),
              progress:
                si.target !== null
                  ? { percent: si.state === 'achieved' ? 100 : si.bar }
                  : undefined,
              onOpen: () => nav(savingPaths.item(si.goal.id)),
            },
          ];
        })
      : [];
    return frame(
      <>
        <MonthHero
          pill={<span className="hg-datepill">{copy.periodRange(from, to)}</span>}
          amount={money(got, masked)}
          meta={needed > 0 ? copy.planOf(money(needed, masked)) : undefined}
          bar={needed > 0 ? (pct ?? 0) : undefined}
        />
        {meId && (
          <IncomeLine
            ownerId={meId}
            from={from}
            to={to}
            masked={masked}
            label={copy.incomePeriodLabel}
            onOpen={() => nav(togetherPaths.moneyInList)}
          />
        )}
        {rows.length > 0 && (
          <section className="hg-checkgroup" aria-label={copy.savingGroup}>
            <SectionHeader
              variant="group"
              title={copy.savingGroup}
              onTitle={() => nav(savingListPath('checklist'), { state: { from: 'month' } })}
              titleLabel={copy.listOpen}
            />
            <ReceiptRows
              label={copy.savingGroup}
              lines={rows}
              labels={{
                handle: copy.handle,
                up: copy.moveUp,
                down: copy.moveDown,
                moved: copy.moved,
                remove: copy.remove,
                removeLabel: copy.removeLabel,
                locked: copy.locked,
              }}
            />
          </section>
        )}
      </>,
    );
  }
  if (!list) {
    // 첫 확인 목록 전(소급 없음, 07 3-1): 월급 계획이 있으면 “11월 25일 첫 월급날에 확인해요” + 월급 계획 보기
    const firstDay = mySplit ? firstPaydayOf(mySplit, base, today, shownPayday) : null;
    // 월급날에 볼 줄 미리 보기(20 W-02 0a, 2026-11-15 3차 검토): 확인 목록에 들어갈 줄을 회색으로, 누를 수 없음
    const preview = (mySplit?.split_line ?? []).filter((l) => l.in_checklist && l.amount > 0);
    const previewName = (l: (typeof preview)[number]) =>
      lineName({ kind: l.kind, goal_id: l.goal_id, user_id: l.user_id, name: l.name }, goalName);
    // 2026-11-19 확정 시안: 날짜 알약 → 큰 금액(계획 합) → “D-6, 5개” → 한 목록(상태 버튼 “25일” 비활성, 템플릿 순서) → 수입 상자
    const ordered = [...preview].sort((x, y) => x.sort - y.sort);
    // 템플릿 줄이 하나도 없으면(월급 0원 포함) 3단계 안내 + 주 버튼만(2026-11-25 사용자 확정, 날짜는 작은 태그)
    if (ordered.length === 0)
      return frame(
        emptyPlan(
          <span className="hg-guide__tag">
            {firstDay ? cycleName(firstDay) : copy.firstWaitNoDate}
          </span>,
        ),
      );
    // 보조 줄 날짜 = 그 줄이 실제로 나가는 날(자동 줄은 나가는 날, 손 줄은 월급날, 2026-11-23 C안)
    const noteOf = (l: (typeof preview)[number]) =>
      l.auto_pay
        ? l.auto_day !== null
          ? copy.waitAuto(autoDayText(l.auto_day))
          : copy.previewAuto
        : firstDay
          ? copy.waitManual(copy.payday(Number(firstDay.slice(8, 10))))
          : undefined;
    return frame(
      <>
        <PaydayPaper>
          <MonthHero
            pill={
              <span className="hg-datepill">
                {firstDay ? cycleName(firstDay) : copy.firstWaitNoDate}
              </span>
            }
            // 큰 금액 = 그 사이클 월급(월급 계획 템플릿과 같은 숫자, 합쳐서면 두 사람 합, 0원이면 “0원”).
            // 줄이 하나도 없으면(월급 0원 포함) 큰 금액·보조 줄 없이 아래 한 줄(2026-11-19 사용자 결정)
            amount={
              ordered.length > 0 ? money(incomeOf(owner, me.data, partner.data), masked) : undefined
            }
            meta={
              firstDay && ordered.length > 0
                ? heroMeta({ preview: { today, payday: firstDay, count: ordered.length } })
                : undefined
            }
          />
          {preview.length > 0 && (
            <div className="hg-checklist__list hg-list--preview">
              {ordered.map((l) => (
                <TransferRow
                  key={l.id}
                  label={previewName(l)}
                  meta={noteOf(l)}
                  amount={money(l.amount, masked)}
                  done={false}
                  checkLabel={copy.previewCheck(previewName(l))}
                  status={{
                    tone: 'wait',
                    paper: true,
                    ariaLabel: copy.waitLabel(
                      previewName(l),
                      money(l.amount, masked),
                      copy.previewWhen,
                    ),
                  }}
                />
              ))}
            </div>
          )}
        </PaydayPaper>
        {meId && (
          <IncomeLine
            ownerId={meId}
            from={`${today.slice(0, 8)}01`}
            to={today}
            masked={masked}
            // 첫 월급날 전: 기록이 없으면 프로필 월급을 값으로(저장은 첫 확인 때 자동 기록)
            fallback={meIncome}
            onOpen={() => nav(togetherPaths.moneyInList)}
          />
        )}
      </>,
      true,
    );
  }

  const shown = shownList ?? list;
  const late = ago > 0 && lateOpen(shown, today, base, shownPayday);
  // 지난 달은 읽기 전용, 늦은 확인 기간이면 남은 손 줄만 체크(07 4장)
  const readOnly = (ago > 0 || isPast(shown.cycle_end)) && !late;
  const lateIds = late ? new Set(lateLines(shown).map((l) => l.id)) : null;
  // 내가 확인할 수 있는 줄 = ‘같이’ 줄 + 내 몫 줄(core lineIsMine = 서버 pay_line_mine). 관리하는 사람 묶음은 2026-11-30 없앰.
  // 남의 몫 손 줄은 같은 목록에 보기만(20 ‘월급 탭 v3’ 줄 주인 4번). 칩 숫자·다 확인 상태는 내 줄만 셈
  const mineOpt = { ownerId: owner, meId: meId ?? '' };
  // 2026-12-02 자동 줄을 없애 모든 줄이 사람이 확인하는 줄
  const mineLines = shown.pay_check_line.filter((l) => l.auto || lineIsMine(l, mineOpt));
  // 줄 주인 꼬리표: 저축·투자는 저금 항목 주인, 그 밖은 줄 주인. 용돈 줄은 이름에 사람이 있어 없음
  const partnerName = partner.data?.nickname || copy.partnerFallback;
  // 내 몫 이름 = 내 닉네임(2026-12-01 사용자 결정, 예전 ‘나’), 없으면 ‘나’
  const myName = me.data?.nickname || copy.ownerMeFallback;
  const ownerOf = (l: PayCheckLine) =>
    l.kind === 'saving'
      ? (goals.data?.find((g) => g.id === l.goal_id)?.owner_user_id ?? l.user_id ?? null)
      : (l.user_id ?? null);
  const ownerTag = (l: PayCheckLine) => {
    const side = lineOwnerSide(ownerOf(l), meId ?? '');
    return side === 'me'
      ? { tag: myName, spoken: myName }
      : side === 'partner'
        ? { tag: partnerName, spoken: partnerName }
        : undefined;
  };
  const finished = late ? null : doneState(mineLines);
  // 2026-12-14 ADR 0014 결정 4(사용자 결정 “마지막 체크를 할 때는 이번 달 결산이 완료된다 안내 → 광고 → 결산표”):
  // 마지막 남은 줄을 확인하면 결산 안내를 띄우고, ‘결산표 보기’를 누르면 광고(건너뛸 수 있음) 뒤 W-21로 간다
  const myWaiting = mineLines.filter((l) => l.state === 'wait' && !l.auto);
  const lastLineId = myWaiting.length === 1 ? myWaiting[0]?.id : undefined;
  const openClose = async () => {
    setClosed(false);
    const ad = await watchAd();
    track('month_close_ad', { result: ad });
    nav(salaryPaths.archive);
  };
  // 제목과 기간 첫날은 같은 날(앞당기기 설정대로, 07 1장, 2026-11-13 UX B M2)
  const start = shownPayday(shown.cycle_start);
  // 상대가 이번 사이클에 월급 계획을 바꿨으면 안내(20 ‘바뀐 직후 W-02 맨 위 안내 한 줄’)
  const split = (splits.data ?? []).find((x) => x.owner_user_id === null);
  const changedBy =
    ago === 0 &&
    split?.updated_by &&
    split.updated_by !== meId &&
    kstDateOf(split.updated_at) >= list.cycle_start
      ? personName(split.updated_by)
      : null;
  const noticeKey = split ? `sweetwo.split-notice.${split.id}` : '';
  const dismissed = (() => {
    if (hidden === split?.updated_at) return true;
    try {
      return localStorage.getItem(noticeKey) === split?.updated_at;
    } catch {
      return false;
    }
  })();
  const dismiss = () => {
    setHidden(split?.updated_at ?? null);
    try {
      localStorage.setItem(noticeKey, split?.updated_at ?? '');
    } catch {
      /* 저장 못 해도 이번 화면에서는 숨김 */
    }
  };
  // 새 사이클 첫 화면 한 줄 “11월 계획대로 체크리스트를 만들었어요”(2026-11-09): 지난 체크리스트가 있을 때(첫 달 아님),
  // 이번 달 내(합쳐서면 공동) 탭, ×로 닫으면 그 체크리스트에서는 다시 안 보임(기기마다)
  const madeKey = `sweetwo.made-notice.${list.id}`;
  const madeSeen = (() => {
    if (madeHidden === list.id) return true;
    try {
      return localStorage.getItem(madeKey) === '1';
    } catch {
      return false;
    }
  })();
  // 다 확인 상태에서는 숨김(2026-11-23): 축하 화면에 “만들었어요” 안내가 같이 남던 것
  const showMade = ago === 0 && !finished && (past.data?.length ?? 0) > 0 && !madeSeen;
  const dismissMade = () => {
    setMadeHidden(list.id);
    try {
      localStorage.setItem(madeKey, '1');
    } catch {
      /* 저장 못 해도 이번 화면에서는 숨김 */
    }
  };
  const income = incomeOf(owner, me.data, partner.data);
  const ownerPeople = [me.data, partner.data]
    .filter((x): x is NonNullable<typeof x> => !!x)
    .map((x) => ({ id: x.id, name: x.nickname ?? '', starter: x.id === sp.created_by }));
  const itemOf = (id: string | null) => (saving.ready && id ? saving.byId(id) : undefined);
  const nameOf = (l: PayCheckLine) => lineName(l, goalName);

  // 줄 하나 건너뛰기(“이번 달은 건너뛸게요”). 2026-12-04: Toast ‘되돌리기’ 없앰(줄을 다시 누르면 바꿀 수 있음)
  const skip = (l: PayCheckLine) => {
    void check(l, 'skipped')
      .then((res) =>
        checkToast(res, {
          line: l,
          name: nameOf(l),
          amount: '',
          to: 'skipped',
          personName,
        }),
      )
      .catch(() => toast(copy.failed));
  };
  const row = (l: PayCheckLine) => {
    const lineOpen = !readOnly && (!lateIds || lateIds.has(l.id));
    // 남의 몫 손 줄: 점 없이 상태 글자만(“대기” / “완료”), 시트 없음
    const view = !l.auto && !lineIsMine(l, mineOpt);
    return (
      <CheckLine
        key={l.id}
        line={l}
        name={nameOf(l)}
        owner={ownerTag(l)}
        personName={personName}
        meId={meId}
        viewOnly={view}
        readOnly={!lineOpen}
        sub={l.auto ? copy.previewAuto : ''}
        onOther={
          !lineOpen
            ? undefined
            : () => nav(`${loc.pathname}${loc.search}`, { state: { other: l.id } })
        }
        onSkip={!lineOpen || l.state === 'skipped' ? undefined : () => skip(l)}
        last={l.id === lastLineId}
        onFinish={() => setClosed(true)}
        changed={changed.has(l.id)}
        onItem={
          ago === 0 && l.kind === 'saving' && l.goal_id && itemOf(l.goal_id)
            ? () => nav(savingPaths.item(l.goal_id ?? ''))
            : undefined
        }
      />
    );
  };
  // 한 목록(2026-11-19 확정 시안): 칩 필터, 남은 줄 먼저 → 확인한 줄 아래. 줄이 자리를 옮기면 짧은 이동 애니메이션
  const counts = chipCounts(mineLines);
  // 종이라 확인해도 줄이 자리를 옮기지 않음(core checkLinesFor). 다 확인 상태에서는 거르지 않고 모두 보임
  const visibleRows = checkLinesFor(shown.pay_check_line, finished ? 'all' : chip);

  const cycles = [list, ...(past.data ?? [])];
  const pick = (i: number) => {
    setAgo(i);
    setChip('all');
    setPickDate(false);
  };
  const dateName = cycleName(start);
  const datePill =
    cycles.length > 1 ? (
      <button
        type="button"
        className="hg-datepill"
        aria-haspopup="dialog"
        aria-label={copy.cyclePick}
        onClick={() => setPickDate(true)}
      >
        {dateName}
        <Icon name="chevron-down" size={16} />
      </button>
    ) : (
      <span className="hg-datepill">{dateName}</span>
    );
  const planned = money(income, masked);
  const noLines = shown.pay_check_line.length === 0;
  // 내 이번 달 확인 목록에 줄이 하나도 없음(파트너 탭·지난 달은 예전 안내 한 줄 그대로)
  const ownEmpty = noLines && ago === 0 && !finished;
  // 수입 카드 기본값: 내 이번 달, 아직 자동 기록 전(지금 확인하면 이 월급이 자동 기록됨)
  const incomeDefault = ago === 0 && !readOnly && !list.auto_income_at;
  // (2026-12-03: 자동 줄을 없앤 2026-12-02부터 ‘자동 줄뿐인 달’이 없어 autoOnly 안내 줄도 없앰)
  const share = {
    received: start,
    people: ownerPeople,
    nameOf,
    whose: 'joint' as const,
    screen: (readOnly || ago > 0 ? 'past' : 'checklist') as 'past' | 'checklist',
  };
  const saved = savedSum(shown.pay_check_line);
  const filters = (
    <LineTabs
      label={copy.manualGroupLabel}
      value={chip}
      onChange={setChip}
      items={[
        { value: 'all', label: copy.chipAll, count: counts.all },
        { value: 'left', label: copy.chipLeft, count: counts.left },
        { value: 'done', label: copy.chipDone, count: counts.done },
      ]}
    />
  );
  const rowsList = <div className="hg-checklist__list">{visibleRows.map(row)}</div>;
  const finishedAll = finished === 'all';
  // 지난 달 보기(‹ › 또는 W-21에서 연 화면)는 “이번 달” 대신 그 달 이름.
  const pastView = ago > 0;
  const finishTitle = pastView
    ? (finishedAll ? copy.heroTitleAllOf : copy.heroTitleMixedOf)(Number(start.slice(5, 7)))
    : finishedAll
      ? copy.heroTitleAll
      : copy.heroTitleMixed;

  return frame(
    <>
      <AchieveWatch from="checklist" />
      {noLines && !ownEmpty && <MonthHero pill={datePill} />}
      {!noLines && (
        <PaydayPaper>
          <MonthHero pill={datePill} amount={planned} />
          {finished ? (
            <div className="hg-w02paper__finish">
              <h2>{finishTitle}</h2>
              <p>{foldText(shown.pay_check_line)}</p>
            </div>
          ) : filters}
          {rowsList}
          {finished && (
            <div className="hg-w02paper__foot">
              {saved > 0 && (
                <p className="hg-w02hero__saved">
                  <span>{copy.savedBefore} <b>{money(saved, masked)}</b> {copy.savedAfter}</span>
                </p>
              )}
              <ShareLink list={shown} income={income} masked={masked} share={share} />
            </div>
          )}
        </PaydayPaper>
      )}
      {late && <LastMonthNote />}
      {showMade && (
        <div className="hg-row" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
          <p className="hg-q__help" style={{ flex: 1 }}>
            {copy.madeFromPlan(Number(list.cycle_start.slice(5, 7)))}
          </p>
          {/* 2026-11-27 ‘버튼·색 정리’ 결정 5: 안내 줄 닫기는 아이콘 버튼(44) */}
          <IconButton icon="x" label={copy.close} ghost onClick={dismissMade} />
        </div>
      )}
      {changedBy && !dismissed && (
        <div className="hg-row" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
          <p className="hg-q__help" style={{ flex: 1 }}>
            {copy.partnerChangedSplit(changedBy)}
          </p>
          {/* 2026-11-27 ‘버튼·색 정리’ 결정 5: 안내 줄 닫기는 아이콘 버튼(44) */}
          <IconButton icon="x" label={copy.close} ghost onClick={dismiss} />
        </div>
      )}
      {noLines &&
        (ownEmpty ? (
          emptyPlan(
            cycles.length > 1 ? datePill : <span className="hg-guide__tag">{dateName}</span>,
          )
        ) : (
          <section className="hg-card hg-card--fill hg-stack">
            <p className="hg-card__meta">{copy.emptyPlan}</p>
          </section>
        ))}
      {meId && !ownEmpty && (
        <IncomeLine
          ownerId={meId}
          alsoOwnerIds={partner.data ? [partner.data.id] : undefined}
          from={shown.cycle_start}
          to={shown.cycle_end}
          masked={masked}
          label={pastView ? copy.incomeCardLabelOf(Number(start.slice(5, 7))) : undefined}
          fallback={incomeDefault ? meIncome : undefined}
          onOpen={() => nav(togetherPaths.moneyInList)}
        />
      )}
      {pickDate && (
        <BottomSheet title={copy.cyclePick} onClose={() => setPickDate(false)}>
          <div className="hg-stack" style={{ gap: 'var(--space-2)' }}>
            {cycles.map((c, i) => (
              <Button
                key={c.id}
                block
                variant={i === ago ? 'primary' : 'secondary'}
                aria-pressed={i === ago}
                onClick={() => pick(i)}
              >
                {cycleName(shownPayday(c.cycle_start))}
              </Button>
            ))}
          </div>
        </BottomSheet>
      )}
      {/* 2026-12-14 ADR 0014 결정 4: 마지막 줄을 확인하면 이번 달 결산이 끝난다 → 광고(건너뛸 수 있음) → 결산표(W-21) */}
      {closed && (
        <Modal
          title={copy.closeTitle}
          body={copy.closeBody}
          confirmLabel={copy.closeSee}
          cancelLabel={copy.closeLater}
          tone="primary"
          onConfirm={() => void openClose()}
          onCancel={() => setClosed(false)}
        />
      )}
    </>,
    !noLines,
  );
}

function PaydayPaper({ children }: { children: ReactNode }) {
  return (
    <div className="hg-w02paper">
      <span className="hg-w02paper__pin" aria-hidden="true" />
      {children}
    </div>
  );
}

/**
 * 월급 계획이 없어 템플릿 줄이 하나도 없을 때(20 W-02 0b, 2026-11-25 사용자 확정 B안): 작은 날짜 태그 + 큰 제목 +
 * 번호 3줄(설명 줄 없음) + 흐려지는 예시 판(aria-hidden) + 아래 고정 버튼.
 * 2026-12-03 사용자 결정으로 모양은 공용 `GuideEmpty`(자산 관리 F-01 빈 상태와 같은 뼈대).
 * 2026-12-14 사용자 결정 “추천 템플릿의 개념은 없애는 게 나을 듯, 오히려 더 헷갈린다”:
 * 주 버튼 하나(‘월 수입 계획 세우기’)로 빈 템플릿을 만들고 W-01에서 줄을 더한다.
 * (2026-12-07 ADR 0013 결정 3의 ‘추천값으로 시작하기 / 직접 만들게요’ 두 갈래는 없앰)
 */
function EmptyPlan({
  tag,
  busy,
  onStart,
}: {
  tag: ReactNode;
  busy: boolean;
  onStart: () => void;
}) {
  return (
    <GuideEmpty
      tag={tag}
      title={copy.guideTitle}
      steps={copy.guideSteps}
      sampleHead={copy.guideSampleHead}
      sampleTag={copy.guideSampleTag}
      sampleSr={copy.guideSampleSr}
      rows={copy.guideSample}
      dots
      action={{ label: copy.startPlan, onClick: onStart, loading: busy }}
    />
  );
}
