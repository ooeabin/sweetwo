import {
  fetchMoneyInPeriod,
  fetchMoneyIns,
  fetchPastChecklists,
  qk,
  type PayChecklist,
  type PayCheckLine,
} from '@sweetwo/api';
import {
  activePlanTemplate,
  chipCounts,
  lineIsMine,
  lineOwnerSide,
  doneState,
  heroMeta,
  joinLineNote,
  periodFillPct,
  periodNeeded,
  checkLinesFor,
  type CheckChip,
  type LineOwnerSide,
  kstDateOf,
  todayKst,
} from '@sweetwo/core';
import {
  BottomSheet,
  Button,
  Chip,
  IconButton,
  Illustration,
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
import { money, useMask } from '../../../shared/mask';
import { spoken } from '../../../shared/masked-text';
import { watchAd } from '../../../shared/ads';
import { toast } from '../../../shared/toast';
import { MainFrame } from '../../frame';
import { CheckLine, checkToast, goalLineName, isPast, lineName } from '../check-line';
import { PersonDot } from '../../../shared/person';
import { copy, savingLineArt, spendLineArtOf } from '../copy';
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
} from '../data';
import { incomeOf, MonthHero } from '../month-parts';
import { salaryPaths, savingListPath, savingPaths, togetherPaths } from '../paths';
import { IncomeLine } from '../money-in-rows';
import { SalaryLoadError, SalaryLoading, useSalaryTitle } from '../salary-tab';
import { useSavingItems } from '../saving';
import { LastMonthNote, lateLines, lateOpen } from './w-02-last-month';
import { W02aOtherAmount } from './w-02a-other-amount';
import { useBackOr } from '../../../shared/back-or';

// W-02 월급날 확인(20 ‘월급 탭 v2.2’ W-02, ADR 0009 결정 2) = 월급 탭 첫 화면 ‘이번 달’.
// 누구 몫 칩 → 날짜와 월급 금액 → 상태 탭 → 종류별 포스트잇 → 수입 한 줄.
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
  // ‘남음’을 보다가 마지막 줄을 확인한 순간을 알아보려고 지난 ‘남음’ 개수를 들고 있는다(아래 chipCounts 뒤에서 씀)
  const wasLeft = useRef(-1);
  const [selectedOwner, setSelectedOwner] = useState<LineOwnerSide>('me');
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
  const ownersLoading =
    space.data?.couple_state === 'connected' && (partner.isLoading || splits.isLoading);
  const skel = useSkeletonHold(
    !me.data || !space.data || !goals.data || lists.isLoading || ownersLoading,
  );
  const shownPayday = useShownPayday();
  const saving = useSavingItems();
  const { masked } = useMask();
  const check = useCheck('w02');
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
  const partnerProfile = partner.data;
  const myName = me.data.nickname || copy.ownerMeFallback;
  const partnerName = partnerProfile?.nickname || copy.partnerFallback;
  const hasPartner = !!partnerProfile;
  // 2026-12-18 사용자 결정 “칩 앞에 프사 넣어 주고(우리 둘은 안 넣어도 됨)”
  const ownerItems: { value: LineOwnerSide; label: string; id?: string }[] = [
    { value: 'me', label: myName, id: me.data.id },
    { value: 'partner', label: partnerName, id: partnerProfile?.id },
  ];
  if (sp.created_by === partnerProfile?.id) ownerItems.reverse();
  ownerItems.push({ value: 'together', label: copy.ownerBothChip });
  const showOwner = (userId: string | null) =>
    !hasPartner || lineOwnerSide(userId, me.data?.id ?? '') === selectedOwner;
  const ownerChips = hasPartner && (
    <div className="hg-form__chips" role="group" aria-label={copy.ownerQ}>
      {ownerItems.map(({ value, label, id }) => (
        <Chip
          key={value}
          selected={selectedOwner === value}
          onClick={() => setSelectedOwner(value)}
        >
          {id && (
            <PersonDot name={label} starter={id === sp.created_by} userId={id} size="sm" plain />
          )}
          {label}
        </Chip>
      ))}
    </div>
  );
  const selectedName = selectedOwner === 'me' ? myName : partnerName;
  const incomeCaption = (
    <div className="hg-w02hero__caption">
      <span>
        {hasPartner
          ? copy.checkIncome(selectedOwner === 'together' ? copy.ownerBothChip : selectedName)
          : copy.myCheckIncome}
      </span>
      {hasPartner && selectedOwner === 'partner' && <span>{copy.checkReadOnly}</span>}
    </div>
  );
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

  // 2026-12-18 사용자 결정 “가운데 정렬”: 비었을 때 한 줄은 종이 자리 가운데에
  const emptyNote = (text: string) => (
    <section className="hg-card hg-card--fill hg-stack hg-w02empty">
      <p className="hg-card__meta">{text}</p>
    </section>
  );
  const mySplit = activePlanTemplate((splits.data ?? []).filter((x) => x.owner_user_id === null));
  const emptyPlan =
    fromArchive || ago > 0 ? (
      emptyNote(copy.emptyPlan)
    ) : (
      <section className="hg-card hg-card--fill hg-stack hg-w02empty">
        <p className="hg-w02empty__title">{copy.noCheckItems}</p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => nav(mySplit ? salaryPaths.planOf(mySplit.id) : salaryPaths.plan)}
        >
          {copy.archiveEmptyPlan}
        </Button>
      </section>
    );
  // 2026-12-18 사용자 결정: 머리 제목은 보고 있는 달(“12월 수입 체크”), 사이클이 없으면 기본 제목
  const page = { title: shownList ? copy.monthTitleOf(shownList.cycle_start) : title };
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
              note: joinLineNote(receiptAutoNote(l, null, true), []),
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
    if (ordered.length === 0) return frame(emptyPlan);
    // 2026-12-18 사용자 결정: 사람 칩에는 그 사람 몫 줄 + ‘같이’ 줄이 함께, ‘같이’ 칩에는 ‘같이’ 줄만
    const visiblePreview = ordered.filter(
      (line) => selectedOwner === 'together' || line.user_id === null || showOwner(line.user_id),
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
        <div className="hg-w02summary">
          {ownerChips}
          <MonthHero
            caption={incomeCaption}
            // 2026-12-18 사용자 결정: 달 이름은 머리 제목이 말한다(알약·앞 글씨 모두 없앰).
            // 월 수입날이 아직 없으면 그 안내만 큰 금액 위에 둔다
            pill={
              firstDay ? undefined : <span className="hg-datepill">{copy.firstWaitNoDate}</span>
            }
            // 큰 금액 = 그 사이클 월급(월급 계획 템플릿과 같은 숫자, 합쳐서면 두 사람 합, 0원이면 “0원”).
            // 줄이 하나도 없으면(월급 0원 포함) 큰 금액·보조 줄 없이 아래 한 줄(2026-11-19 사용자 결정)
            amount={
              ordered.length > 0
                ? money(
                    incomeOf(
                      hasPartner
                        ? selectedOwner === 'together'
                          ? null
                          : selectedOwner === 'me'
                            ? (me.data?.id ?? null)
                            : (partner.data?.id ?? null)
                        : (me.data?.id ?? null),
                      me.data,
                      partner.data,
                    ),
                    masked,
                  )
                : undefined
            }
            meta={
              firstDay && ordered.length > 0
                ? heroMeta({ preview: { today, payday: firstDay, count: ordered.length } })
                : undefined
            }
          />
        </div>
        {visiblePreview.length === 0 ? (
          emptyNote(copy.emptyPlan)
        ) : (
          <PaydayPapers
            lines={visiblePreview}
            preview
            renderRow={(l) => (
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
            )}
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
  const ownerOf = (l: PayCheckLine) =>
    l.kind === 'saving'
      ? (goals.data?.find((g) => g.id === l.goal_id)?.owner_user_id ?? l.user_id ?? null)
      : (l.user_id ?? null);
  const ownerTag = (ownerId: string | null) => {
    const side = lineOwnerSide(ownerId, meId ?? '');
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
  // 2026-12-18 사용자 결정 “월 수입도 개개인 각각의 걸로 보여 줘”: 큰 금액은 고른 칩의 사람 월 수입,
  // ‘같이’ 칩에서만 두 사람 합(혼자 쓰면 늘 내 월 수입)
  const chipOwnerId = (side: LineOwnerSide): string | null =>
    side === 'together' ? null : side === 'me' ? (me.data?.id ?? null) : (partner.data?.id ?? null);
  const shownOwner = hasPartner ? chipOwnerId(selectedOwner) : (me.data?.id ?? null);
  const income = incomeOf(shownOwner, me.data, partner.data);
  const nameOf = (l: PayCheckLine) => lineName(l, goalName);

  // 줄 하나 건너뛰기(“이번 달은 건너뛸게요”). 2026-12-04: Toast ‘되돌리기’ 없앰(줄을 다시 누르면 바꿀 수 있음)
  // 2026-12-18 사용자 결정 “각 항목들 앞에 항목에 해당하는 이모지 넣어 줘(템플릿에서 쓴)”:
  // W-01 템플릿 줄과 같은 그림(저축·투자는 종류 칩 그림, 지출은 이름 칩 그림). 파일이 없으면 Illustration이 null
  // 2026-12-18 ‘직접 정하기 아이콘’: 고른 아이콘(저축·투자는 항목 goal.art, 지출은 템플릿 줄 split_line.art)이 먼저
  const lineArt = (l: PayCheckLine) => {
    const name = nameOf(l);
    const key =
      l.kind === 'saving'
        ? savingLineArt(name, goals.data?.find((g) => g.id === l.goal_id)?.art)
        : spendLineArtOf(
            name,
            (splits.data ?? []).flatMap((x) => x.split_line).find((x) => x.id === l.split_line_id)
              ?.art,
          );
    return key ? <Illustration name={key} className="hg-checkline__art" /> : undefined;
  };
  const row = (l: PayCheckLine, o?: { name?: string; noArt?: boolean; noOwner?: boolean }) => {
    const lineOpen = !readOnly && (!lateIds || lateIds.has(l.id));
    // 남의 몫 손 줄: 점 없이 상태 글자만(“대기” / “완료”), 시트 없음
    const view = !l.auto && !lineIsMine(l, mineOpt);
    const showOwnerTag = !hasPartner || selectedOwner === 'together';
    return (
      <CheckLine
        key={l.id}
        line={l}
        name={o?.name ?? nameOf(l)}
        lead={o?.noArt ? undefined : lineArt(l)}
        owner={
          showOwnerTag && !o?.noOwner ? ownerTag(hasPartner ? l.user_id : ownerOf(l)) : undefined
        }
        personName={personName}
        meId={meId}
        viewOnly={view}
        // 2026-12-18 사용자 결정 “전체 탭에서는 파트너도 체크박스 비활성화된 채로(정렬 때문에)”
        keepCheck={hasPartner && selectedOwner === 'together'}
        readOnly={!lineOpen}
        sub={l.auto ? copy.previewAuto : ''}
        // 2026-12-18 사용자 결정: 화면을 넘기지 않고 시트 안에서 금액·사유를 받아 바로 확인한다
        onOtherAmount={
          !lineOpen
            ? undefined
            : (amount, note) => {
                void check(l, 'checked', amount, 'checkbox', note)
                  .then((res) =>
                    checkToast(res, {
                      line: l,
                      name: nameOf(l),
                      amount: money(amount, masked),
                      to: 'checked',
                      personName,
                    }),
                  )
                  .catch(() => toast(copy.failed));
              }
        }
        last={l.id === lastLineId}
        onFinish={() => setClosed(true)}
        changed={changed.has(l.id)}
      />
    );
  };
  // 같이 낸 항목의 확인 줄은 각자 user_id를 갖는다(ADR 0013).
  // 2026-12-18 사용자 결정 “각각 프로필에서도 같이 항목 중 해당하는 금액이 있어야 함”:
  // 사람 칩은 **그 사람이 확인할 줄 모두**(제 몫 줄 + ‘같이’ 줄에서 그 사람 몫)를 보여 주고,
  // 같은 날 “우리 둘 칩 내용에는 ‘같이’에 해당하는 내용 외에도 모든 항목들 다 보여야 함”:
  // ‘우리 둘’ 칩은 두 사람 줄을 모두 모아 본다(사람 꼬리표로 갈려 보인다)
  const ownerRows = shown.pay_check_line.filter(({ user_id: user }) =>
    !hasPartner || selectedOwner === 'together'
      ? true
      : lineOwnerSide(user, me.data?.id ?? '') === selectedOwner,
  );
  const counts = chipCounts(ownerRows);
  // 2026-12-18 제보 “내 것만 정산돼도 다 정산 완료로 보이는데 파트너는 따로 체크해야지”:
  // 완료 한 줄은 **지금 보고 있는 칩** 기준이다(사람 칩이면 그 사람 몫, ‘전체’면 두 사람 줄 모두)
  const viewDone = !late && ownerRows.length > 0 && counts.left === 0;
  // 2026-12-18 제보 “정산 체크가 완료됐을 때 남은(완료) 리스트가 제대로 안 보임”:
  // ‘남음’을 보고 있다가 마지막 줄을 확인하면 그 탭이 비어 목록이 사라진다. 그 순간 한 번만 전체로 옮긴다.
  // (2026-12-18 제보 “남음이 0일 때 클릭이 안 돼”: 늘 전체로 바꿔 그리면 ‘남음’ 탭을 고를 수 없어서다)
  if (wasLeft.current !== counts.left) {
    const before = wasLeft.current;
    wasLeft.current = counts.left;
    if (before > 0 && counts.left === 0 && chip === 'left') setChip('all');
  }
  const visibleRows = checkLinesFor(ownerRows, chip);
  /**
   * 2026-12-18 사용자 결정 “전체 탭 내에서는 ‘같이’에 해당하는 항목 리스트 구조를 항목을 대분류로 묶고
   * 그 아래에 각각 닉네임과 금액을 보여 주자”: 한 줄에서 갈린 두 확인 줄은 항목 이름 아래 사람별로 모아 그린다
   */
  const renderRows = (rows: PayCheckLine[]) => {
    if (selectedOwner !== 'together' || !hasPartner) return rows.map((l) => row(l));
    const keyOf = (l: PayCheckLine) => l.split_line_id ?? l.id;
    const done = new Set<string>();
    const out: ReactNode[] = [];
    for (const l of rows) {
      const key = keyOf(l);
      if (done.has(key)) continue;
      done.add(key);
      const group = rows.filter((x) => keyOf(x) === key);
      // 2026-12-18 사용자 결정 “‘같이’에 해당하는 항목이 아니어도 전체 칩에서는 똑같이 보이게”:
      // 혼자 내는 줄도 같은 묶음 모양(항목 이름 머리 + 그 아래 닉네임·금액)으로 그린다
      out.push(
        <section key={key} className="hg-checkitem" aria-label={nameOf(l)}>
          <p className="hg-checkitem__head">
            {lineArt(l)}
            {nameOf(l)}
          </p>
          {group.map((g) =>
            row(g, { name: personName(g.user_id) ?? '', noArt: true, noOwner: true }),
          )}
        </section>,
      );
    }
    return out;
  };

  const cycles = [list, ...(past.data ?? [])];
  const pick = (i: number) => {
    setAgo(i);
    setChip('all');
    setPickDate(false);
  };
  // 2026-12-18 사용자 결정 “금액 앞에 ~월 작은 글씨도 제거하고 타이틀에 12월 수입 체크”:
  // 달 이름은 머리 제목이 말하고, 지난 사이클을 고르는 ⌄만 큰 금액 줄 끝에 남긴다
  // (그 전 같은 날 결정으로 날짜 알약 “12월 31일 수입”을 없앴다)
  const cyclePick = cycles.length > 1 && (
    <IconButton
      icon="chevron-down"
      label={copy.cyclePick}
      ghost
      onClick={() => setPickDate(true)}
    />
  );
  const planned = money(income, masked);
  const noLines = shown.pay_check_line.length === 0;
  // 내 이번 달 확인 목록이 비어 있으면 입금 요약도 숨긴다.
  const ownEmpty = noLines && ago === 0 && !finished;
  // (2026-12-03: 자동 줄을 없앤 2026-12-02부터 ‘자동 줄뿐인 달’이 없어 autoOnly 안내 줄도 없앰)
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
  // 지난 달 보기(‹ › 또는 W-21에서 연 화면)는 “이번 달” 대신 그 달 이름.
  const pastView = ago > 0;

  return frame(
    <>
      {noLines && (!ownEmpty || cycles.length > 1) && <MonthHero action={cyclePick} />}
      {!noLines && (
        <div className="hg-w02summary">
          {ownerChips}
          {/* 2026-12-18 사용자 결정 “모두 체크된 경우 텍스트가 너무 많음 → 한 문장만, 공유하기 제거” +
              “‘12월 정산 완료!’ 해서 금액 바로 밑에 붙이자” */}
          <MonthHero
            caption={incomeCaption}
            amount={planned}
            action={cyclePick}
            meta={
              viewDone ? (
                <span className="hg-w02done">
                  {hasPartner && selectedOwner !== 'together'
                    ? copy.ownerDone(selectedName)
                    : copy.monthDone(Number(start.slice(5, 7)))}
                  {/* 축하 표시는 앱 그림체 컨페티(2026-12-18 사용자 결정 “축하 이모지는 컨페티로, 우리 그림체 스타일”) */}
                  <Illustration name="done-confetti" className="hg-w02done__art" />
                </span>
              ) : undefined
            }
          />
          {ownerRows.length > 0 && filters}
        </div>
      )}
      {!noLines &&
        (visibleRows.length > 0 ? (
          <PaydayPapers lines={visibleRows} ownerRows={ownerRows} renderRows={renderRows} />
        ) : (
          // 2026-12-18 사용자 결정 “완료 탭에서는 비어 있는 문구 다르게”
          emptyNote(
            chip === 'done' ? copy.emptyDone : chip === 'left' ? copy.emptyLeft : copy.emptyPlan,
          )
        ))}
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
      {noLines && emptyPlan}
      {/* 2026-12-18 사용자 결정 “이번 달 수입 영역도 제거”: 수입 기록은 W-01 요약의 큰 금액(밑줄)으로 간다 */}
      {/* 2026-12-18 사용자 결정 “템플릿 수정 버튼을 하단에 넣어 줘”: 이번 달 쓰는 템플릿(W-01)으로 간다 */}
      {mySplit && !pastView && !noLines && !fromArchive && (
        <div className="hg-row" style={{ justifyContent: 'center' }}>
          {/* 2026-12-18 사용자 결정 “템플릿 수정하기는 작은 버튼으로”: 보이는 높이 32 작은 보조 버튼 */}
          <Button variant="secondary" size="sm" onClick={() => nav(salaryPaths.planOf(mySplit.id))}>
            {copy.templateEdit}
          </Button>
        </div>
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

function PaydayPapers<T extends { kind: PayCheckLine['kind'] }>({
  lines,
  ownerRows,
  preview,
  renderRow,
  renderRows,
}: {
  lines: readonly T[];
  ownerRows?: readonly PayCheckLine[];
  preview?: boolean;
  renderRow?: (line: T) => ReactNode;
  /** 줄 묶음을 통째로 그리기(‘전체’ 칩에서 같이 내는 항목을 항목별로 묶을 때, 2026-12-18) */
  renderRows?: (rows: T[]) => ReactNode;
}) {
  const group = (title: string, saving: boolean) => {
    const matches = (line: { kind: PayCheckLine['kind'] }) => (line.kind === 'saving') === saving;
    // 상태 탭으로 가린 줄도 남은 개수에 포함한다. 미리 보기에는 체크 상태가 없다.
    const left = ownerRows && chipCounts(ownerRows.filter(matches)).left;
    return { title, rows: lines.filter(matches), left };
  };
  return [group(copy.savingGroup, true), group(copy.spendGroup, false)].map(
    ({ title, rows, left }) =>
      rows.length > 0 && (
        <div key={title} className="hg-w02paperwrap">
          <section className="hg-w02paper" aria-label={title}>
            <SectionHeader
              title={title}
              variant="group"
              action={
                left !== undefined && (
                  <span className="hg-w02paper__left">{copy.paperLeft(left)}</span>
                )
              }
            />
            <div className={preview ? 'hg-checklist__list hg-list--preview' : 'hg-checklist__list'}>
              {renderRows ? renderRows(rows) : rows.map((r) => renderRow?.(r))}
            </div>
          </section>
        </div>
      ),
  );
}
