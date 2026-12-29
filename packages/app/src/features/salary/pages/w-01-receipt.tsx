import {
  dismissHomeTask,
  fetchAdditionalIncome,
  qk,
  salaryChangeKeys,
  saveTemplateLines,
  scheduleSalaryChange,
  setSavingOwner,
  SplitBlocked,
  StaleTemplate,
  type SplitLine,
  type TemplateLineSave,
  updateMe,
} from '@sweetwo/api';
import { isOnline, pickPlanTemplate } from '@sweetwo/api';
import {
  activePlanTemplate,
  amountBand,
  groupSpendLines,
  planRatio,
  joinLineNote,
  lineOwnerSide,
  leftoverMine,
  lineShares,
  sharesToSave,
  ownerChoiceShown,
  planSummary,
  planTemplateLabel,
  type LineOwnerSide,
  type PickArtKey,
  salaryChangedTaskOpen,
  todayKst,
} from '@sweetwo/core';
import {
  Button,
  Icon,
  IconButton,
  Illustration,
  ListRow,
  Modal,
  PlanCard,
  PlanStage,
  PlanSummary,
  ReceiptRows,
  type ReceiptLine,
  useSkeletonHold,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm, useRemoveConfirm } from '../../../shared/confirm';
import { draftChanged, toDraft, toSave, usePlanDraft, type DraftLine } from '../plan-draft';
import { changeBand, track } from '../../../shared/analytics';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { speakMasked, spoken } from '../../../shared/masked-text';
import { PersonDot } from '../../../shared/person';
import { toast } from '../../../shared/toast';
import { MainFrame } from '../../frame';
import { goalLineName } from '../check-line';
import { copy, savingLineArt, spendChipCategory, spendLineArtOf } from '../copy';
import {
  useChecklists,
  useGoals,
  useMe,
  usePartner,
  useSpace,
  useSplits,
  useSplitWrite,
} from '../data';
import { baseDayOf, salaryChangedDay } from '../cycle';
import { useQuery } from '@tanstack/react-query';
import { fetchSalaryChanges } from '@sweetwo/api';
import { salaryPaths, savingPaths, togetherPaths } from '../paths';
import { sharePlan, type PlanImageModel } from '../receipt-image';
import { IncomeSheet, PlanSheet } from '../receipt-parts';
import { W01eSpendAdd } from './w-01e-spend-add';
import { SalaryLoadError, SalaryLoading } from '../salary-tab';
import { SavingAskSheet } from '../saving-parts';
import { useSavingItems } from '../saving';

// from: W-10 ‘매달 금액 바꾸기’(?line=)로 연 시트(분석 entry saving_detail, 주소의 line은 열자마자 지움)
type Sheet = { line: SplitLine; from?: 'saving_detail' } | { income: true } | null;
const MAX_CUSTOM = 20; // 직접 추가 줄 한도(2026-11-27 10 → 20, 서버 too_many_custom)

// W-01 월급 계획 영수증(20 W-01, 2026-11-09). 별도 화면(/salary/plan, 2026-11-18 구간 탭 없앰).
// 고칠 때마다 바로 저장(줄 RPC). 순서 바꾸기: 손잡이·위아래로 순서(‘완료’에서 한 번에).
// 2026-12-04 사용자 결정: 줄 지우기는 줄 상세(지출 W-01d, 저축·투자 W-10)에서 확인창과 함께, 되돌리기 Toast 없음.
// 월급 계획은 늘 둘이 하나(2026-11-30 ADR 0011, 사람 탭·보내기 줄·분담 입구 없음). 해제 대기 중 보기만.
// ?line={저금 항목 id}: 그 저금 줄 금액 시트를 열고 시작(W-10 ‘매달 금액 바꾸기’). ?income=1: 월급 금액 시트(‘월급 고치기’).
export function W01Receipt({ templateId }: { templateId?: string }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const me = useMe();
  const space = useSpace();
  const goals = useGoals();
  const splits = useSplits();
  // 이번 달 확인 목록(이미 체크한 줄을 지울 때 더 세게 알리려고, 2026-12-18 사용자 결정)
  const checklists = useChecklists();
  const partner = usePartner();
  const today = todayKst();
  const monthStart = `${today.slice(0, 8)}01`;
  const additionalIncome = useQuery({
    queryKey: [...qk.moneyIns, 'additional', monthStart, today],
    queryFn: () => fetchAdditionalIncome(monthStart, today),
  });
  const write = useSplitWrite();
  const { masked } = useMask();
  const [edit, setEdit] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  // 상대가 먼저 바꿔서 저장하지 못함(서버 stale_template, 2026-12-16)
  const [stale, setStale] = useState(false);
  // 지출 추가 한 화면(W-01e, 2026-11-23): 열려 있으면 W-01 대신 그리고, 닫으면 같은 자리로 돌아옴
  const [spendForm, setSpendForm] = useState<{
    name: string;
    chip: string | null;
    first: boolean;
    custom: boolean;
  } | null>(null);
  const scrollAt = useRef(0);
  useEffect(() => {
    if (!spendForm && scrollAt.current) {
      window.scrollTo(0, scrollAt.current);
      scrollAt.current = 0;
    }
  }, [spendForm]);
  // 이 화면에서 빈 지출 카드를 한 번 봤으면 나갈 때까지 W-01e를 첫 달 칩(월세 … 생활비)으로 엶(이어서 생활비 등을 넣게)
  const [spendAsk, setSpendAsk] = useState(false);
  const [fold, setFold] = useState(false);
  const [busy, setBusy] = useState(false);
  // 빈 지출 카드 칩: 처음 비었다고 본 뒤에는 줄을 넣어도(생활비 칩 등 이어서 넣게) 화면을 나갈 때까지 둠
  const [sharing, setSharing] = useState(false);
  const lineParam = params.get('line');
  const loc = useLocation();
  const fromMonth = (loc.state as { from?: string } | null)?.from === 'month';
  // W-11에서 초안에 담아 온 새 저축·투자 줄(아직 항목이 없어 초안 key로 강조한다, 2026-12-16)
  const freshKey = (loc.state as { freshKey?: string } | null)?.freshKey;
  // ‹ = 온 곳(W-02 링크로 열었으면 W-02, 2026-11-18), 바로 열렸으면 월급 템플릿(2026-12-03)
  const back = useBackOr(fromMonth ? salaryPaths.checklist : salaryPaths.templates);
  // 저장하지 않은 초안을 들고 떠날 때(확인창 기준 ②, 공통 훅 shared/confirm)
  const leave = useLeaveConfirm();
  // 줄 지우기(확인창 기준 ①, 2026-12-17 사용자 결정): 초안에서 빼는 것도 묻는다
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeLineBody });
  // 저축·투자 묶음(2026-11-18 W-13을 합침): 줄마다 모은 금액·진행, 방금 만든 줄 강조
  const saving = useSavingItems();
  const [fresh, setFresh] = useState<string | null>(null);
  const [askFor, setAskFor] = useState<{ ask: 'invite'; id: string } | null>(null);
  const [askLater, setAskLater] = useState<{ ask: 'invite'; id: string } | null>(null);
  const newParam = params.get('new');
  const askParam = params.get('ask');
  const scrolled = useRef(false);
  const qc = useQueryClient();
  const changes = useQuery({ queryKey: qk.salaryChanges, queryFn: fetchSalaryChanges });

  const m = me.data;
  const sp = space.data;
  const p = partner.data ?? null;
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  const skel = useSkeletonHold(!m || !sp || !goals.data || !splits.data);
  const pending = sp?.couple_state === 'unlink_pending';
  // 보관함에서 고른 템플릿(2026-12-03 ADR 0012). id가 없으면 이번 달 쓰는 템플릿
  // (월급 계획은 늘 둘이 하나 = owner_user_id null, ADR 0011. 벌 수만 여럿)
  const joints = splits.data?.filter((x) => x.owner_user_id === null) ?? [];
  const split = templateId
    ? joints.find((x) => x.id === templateId)
    : (activePlanTemplate(joints) ?? undefined);
  // 이번 달 쓰는 템플릿이 아니면 월급날 확인 목록·홈과 이어지지 않는다(그 템플릿만 고친다)
  const isCurrent = !!split?.is_active;
  /**
   * 이번 달에 이미 체크(또는 건너뜀)한 줄(2026-12-18 사용자 결정 “이미 체크된 항목을 템플릿에서 지울 때는
   * 에러 색상으로 더 강하게 경고”). 체크한 줄은 템플릿을 고쳐도 그대로 남지만(sync_checklist는 대기 줄만
   * 다시 만든다), 지우는 사람에게는 알려 준다. 이번 달 쓰는 템플릿일 때만 뜻이 있다
   */
  const checkedLines = new Set(
    isCurrent
      ? (checklists.data ?? [])
          .flatMap((c) => c.pay_check_line ?? [])
          .filter((l) => l.state !== 'wait' && l.split_line_id)
          .map((l) => l.split_line_id as string)
      : [],
  );
  const canEdit = !!split && !pending;
  const serverLines = [...(split?.split_line ?? [])].sort((a, b) => a.sort - b.sort);
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 줄을 고쳐도 바로 저장하지 않고 초안(features/salary/plan-draft)에
  // 쌓았다가 머리 ‘저장하기’ 한 번에 보낸다. 순서 바꾸기도 초안에 담긴다
  const draft = usePlanDraft();
  const splitVer = split?.version ?? null;
  const draftOpen = draft.splitId;
  useEffect(() => {
    if (split && splitVer !== null) draft.open(split.id, splitVer, split.split_line);
    // split.split_line은 version이 오를 때만 바뀐다(서버 RPC마다 version을 올린다).
    // draftOpen: 저장한 뒤(초안을 버린 뒤)에는 서버 줄로 초안을 다시 연다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [split?.id, splitVer, draftOpen]);
  // 초안이 아직 이 템플릿 것이 아니면(첫 그림) 서버 줄 그대로
  const onDraft = draft.splitId === split?.id && split !== undefined;
  const draftLines: DraftLine[] = onDraft ? draft.lines : serverLines.map(toDraft);
  const dirty = onDraft && draftChanged(draft);
  // 초안 줄을 화면이 쓰는 SplitLine 모양으로(새 줄은 id 자리에 임시 키). `draft`로 원래 초안 줄도 들고 다닌다
  const asLine = (d: DraftLine): SplitLine & { draft: DraftLine } => ({
    id: d.key,
    split_id: split?.id ?? '',
    space_id: sp?.id ?? '',
    kind: d.kind,
    goal_id: d.goalId ?? null,
    user_id: d.userId ?? null,
    name: d.name ?? d.newGoal?.name ?? null,
    amount: d.amount,
    sort: 0,
    starter_amount: d.starter ?? null,
    memo: d.memo ?? d.newGoal?.memo ?? null,
    category: d.category ?? null,
    // 직접 정하기 아이콘(2026-12-18): 지출 줄은 줄 것, 아직 저장하지 않은 저축·투자 줄은 새 항목 것
    art: d.art ?? d.newGoal?.art ?? null,
    in_checklist: true,
    auto_pay: false,
    auto_day: null,
    created_at: null,
    created_by: null,
    draft: d,
  });
  const lines = draftLines.map(asLine);

  // W-10 ‘매달 금액 바꾸기’: 그 저금 줄 시트를 열고 시작(한 번)
  useEffect(() => {
    if (!lineParam || !split) return;
    const l = split.split_line.find((x) => x.goal_id === lineParam);
    // 2026-12-17(ADR 0015): 모든 줄을 누구나 고친다 — 남의 몫 저금 줄도 시트를 연다
    if (l && canEdit) setSheet({ line: l, from: 'saving_detail' });
    const next = new URLSearchParams(params);
    next.delete('line');
    setParams(next, { replace: true });
  }, [lineParam, split, canEdit, params, setParams]);

  // `?income=1`: 월급 금액 시트(3b)를 열고 시작(한 번). W-11·W-10 매달 금액이 월급을 넘을 때 ‘월급 고치기’(2026-11-26)
  const incomeParam = params.get('income');
  useEffect(() => {
    if (!incomeParam || !m) return;
    if (!pending) {
      track('salary_line_edit_opened', { joint: true, was_zero: (m.monthly_income ?? 0) === 0 });
      setSheet({ income: true });
    }
    const next = new URLSearchParams(params);
    next.delete('income');
    setParams(next, { replace: true });
  }, [incomeParam, m, pending, params, setParams]);

  useEffect(() => {
    if (!freshKey) return;
    setFresh(freshKey);
    const t = setTimeout(() => setFresh(null), 2000);
    return () => clearTimeout(t);
  }, [freshKey]);

  // W-11로 방금 만든 저축·투자(`?new=`, 2026-11-18): 그 줄을 잠깐 강조 + 묶음으로 스크롤. `?ask=invite`면 초대 물음 시트
  useEffect(() => {
    if (!newParam || !split) return;
    const l = split.split_line.find((x) => x.goal_id === newParam);
    if (!l) return;
    setFresh(l.id);
    // 초대 물음 시트는 강조가 끝난 뒤에(2026-11-23)
    if (askParam === 'invite') setAskLater({ ask: askParam, id: newParam });
    const next = new URLSearchParams(params);
    next.delete('new');
    next.delete('ask');
    setParams(next, { replace: true });
  }, [newParam, askParam, split, params, setParams]);
  // 새 줄 강조: 옅은 오렌지 2초 + 서서히 사라짐(0.5초). ‘동작 줄이기’면 애니메이션 없이 2초 표시. 화면 밖이면 그 줄로 스크롤
  useEffect(() => {
    if (!fresh) return;
    const reduce =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document
      .querySelector<HTMLElement>(`[data-row-id="${fresh}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    const t = setTimeout(() => setFresh(null), reduce ? 2000 : 2500);
    return () => clearTimeout(t);
  }, [fresh]);
  useEffect(() => {
    if (fresh || !askLater) return;
    setAskFor(askLater);
    setAskLater(null);
  }, [fresh, askLater]);
  const planReady = !!(me.data && space.data && goals.data && splits.data);
  // 주소 `#saving`이나 방금 만든 줄이면 저축·투자 묶음으로 스크롤(한 번).
  // 2026-12-14 사용자 제보 “‘월 수입 계획 템플릿을 완성해 볼까요?’를 누르면 템플릿 가장 아래로
  // 스크롤된 채로 보임”: 저축·투자 묶음이 맨 아래라 즉시 점프하면 어디로 왔는지 알 수 없었다.
  // 위에서부터 **부드럽게** 내려가 어디로 가는지 보이게 한다(‘동작 줄이기’면 예전처럼 바로, 새 줄 강조와 같은 방식)
  useEffect(() => {
    if (!planReady || scrolled.current) return;
    if (loc.hash !== '#saving' && !fresh) return;
    const el = document.getElementById('saving');
    if (!el) return;
    scrolled.current = true;
    const reduce =
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // 한 프레임 뒤에: 화면이 맨 위로 한 번 그려진 뒤 움직여야 ‘내려간다’가 보인다
    const id = requestAnimationFrame(() =>
      el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }),
    );
    return () => cancelAnimationFrame(id);
  }, [planReady, loc.hash, fresh]);
  // 분석: 저축·투자 묶음으로 열림(옛 W-13 열림 이벤트 이름 그대로)
  const viewedEntry = params.get('from');
  const viewed = useRef(false);
  useEffect(() => {
    if (viewed.current || loc.hash !== '#saving' || !saving.ready) return;
    viewed.current = true;
    track('saving_list_viewed', {
      entry:
        viewedEntry === 'checklist' || viewedEntry === 'home' || viewedEntry === 'split'
          ? viewedEntry
          : 'direct',
      items_count: saving.live.length,
    });
  }, [loc.hash, saving, viewedEntry]);

  // 월급이 바뀐 달 띠(H-06 6번, 07 5장): W-01을 열면 끝냄(home_task_state done)
  const changedDay = m && sp ? salaryChangedDay(changes.data, m.id, baseDayOf(m, sp)) : null;
  useEffect(() => {
    if (
      !changedDay ||
      !salaryChangedTaskOpen({ appliedDay: changedDay, today: todayKst(), done: false })
    )
      return;
    void dismissHomeTask(`salary_changed:${changedDay}`, 'done')
      .then(() => qc.invalidateQueries({ queryKey: qk.homeTasks }))
      .catch(() => undefined);
  }, [changedDay, qc]);

  // 못 불러오면 오류 카드 + 다시 시도(13 공통 상태 7번, S5-02), 불러오는 중은 구간 탭 + 본문 뼈대(13-5, S5-11)
  const loads = [me, space, goals, splits];
  if (loads.some((q) => q.isError && !q.data))
    return (
      <SalaryLoadError
        value="plan"
        onRetry={() => {
          for (const q of loads) if (!q.data) void q.refetch();
        }}
      />
    );
  // 뼈대는 한 번 그리면 0.4초 유지(2026-12-08 사용자 결정, ui useSkeletonHold)
  if (skel || !m || !sp || !goals.data || !splits.data) return <SalaryLoading value="plan" />;
  // 템플릿이 하나도 없으면(첫 사용) 보관함으로 — 첫 템플릿은 W-02 빈 상태에서 둘이 같이 만든다
  // (2026-12-07 ADR 0013 결정 3, 예전 ‘그 자리에서 자동 생성’은 없앰). 없는 템플릿 id(지운 템플릿의 옛 주소·북마크)도 보관함으로
  if (joints.length === 0 || (templateId && !split))
    return <Navigate to={salaryPaths.templates} replace />;

  // 줄 주인 ‘누구 몫’(20 ‘월급 탭 v3’ 줄 주인, 2026-11-30 ADR 0011): 저축·투자는 저금 항목 주인, 그 밖은 줄 주인(null = 같이)
  const partnerName = p?.nickname || copy.partnerFallback;
  // 내 몫 이름 = 내 닉네임(2026-12-01 사용자 결정, 예전 ‘나’), 없으면 ‘나’
  const myName = m.nickname || copy.ownerMeFallback;
  // ‘같이’ 줄 사람별 금액(2026-12-07 ADR 0013): 연결된 두 사람만, starterId = 공간을 만든 사람
  const connected = sp.couple_state === 'connected' && !!p;
  const starterId = sp.created_by;
  const ownerOf = (l: SplitLine) =>
    l.kind === 'saving'
      ? (goals.data.find((g) => g.id === l.goal_id)?.owner_user_id ?? l.user_id ?? null)
      : (l.user_id ?? null);
  // 줄 하나의 초안(화면 줄 id = 초안 key)
  const draftOf = (id: string) => draftLines.find((d) => d.key === id);
  const ownerIdOf = (side: LineOwnerSide) =>
    side === 'together' ? null : side === 'me' ? m.id : (p?.id ?? null);
  const showOwner = ownerChoiceShown(sp.couple_state) && !!p;
  // 이름 앞 꼬리표: 주인 있는 지출·저축·투자 줄만
  const ownerTag = (l: SplitLine) => {
    const side = lineOwnerSide(ownerOf(l), m.id);
    return side === 'me' ? myName : side === 'partner' ? partnerName : undefined;
  };
  const ownerSpoken = (l: SplitLine, rest: string) => {
    const side = lineOwnerSide(ownerOf(l), m.id);
    return copy.ownerSpoken(side === 'me' ? myName : side === 'partner' ? partnerName : null, rest);
  };
  const goalName = goalLineName(goals.data);
  const nameOf = (l: Pick<SplitLine, 'kind' | 'goal_id' | 'user_id' | 'name'>) =>
    // 아직 저장하지 않은 저축·투자 줄은 항목(goal)이 없어서 초안에 적어 둔 이름을 쓴다
    l.kind === 'saving' ? (l.goal_id ? goalName(l.goal_id) : (l.name ?? '')) : (l.name ?? '');
  // 줄 그림(2026-12-18 ‘직접 정하기 아이콘’): 고른 아이콘(저축·투자는 항목 goal.art, 지출은 줄 art) →
  // 없으면 이름으로(칩 이름이면 칩 그림) → 없으면 자리째 없음(copy savingLineArt·spendLineArtOf 한 곳)
  const artOf = (l: SplitLine) =>
    l.kind === 'saving'
      ? savingLineArt(
          nameOf(l),
          l.goal_id ? goals.data.find((g) => g.id === l.goal_id)?.art : l.art,
        )
      : spendLineArtOf(nameOf(l), l.art);
  const won = (v: number) => money(v, masked);
  // 보이는 금액 글자(가리기면 화면 읽기는 “가려진 금액”, 11 9장)
  const shown = (text: string) => speakMasked(text);
  const income = (m.monthly_income ?? 0) + (p?.monthly_income ?? 0);
  const extraIncomeOf = (id: string) =>
    pending && id !== m.id ? 0 : (additionalIncome.data?.[id] ?? 0);
  const displayedIncome = income + extraIncomeOf(m.id) + (p ? extraIncomeOf(p.id) : 0);
  const savingLines = lines.filter((l) => l.kind === 'saving');
  // 지출 줄은 월급 계획 순서 그대로, 편집 모드 순서 바꾸기도 이 순서 안에서(2026-12-01 맨 위 고정 용돈 줄 없앰)
  const spendLines = lines.filter((l) => l.kind !== 'saving');
  const sum = (ls: SplitLine[]) => ls.reduce((s, l) => s + l.amount, 0);
  const savingSum = sum(savingLines);
  const spendSum = sum(spendLines);
  const ratio = planRatio({ income, saving: savingSum, spend: spendSum });
  const left = ratio.left;
  const closed = goals.data.filter((g) => !g.deleted_at && !!g.closed_at);
  const whose = 'joint';

  // ── 쓰기(줄마다 바로 저장) ─────────────────────────────────────────────
  const offline = () => {
    if (!isOnline()) {
      toast(sharedCopy.needOnline);
      return true;
    }
    return false;
  };
  const failed = (e: unknown) => {
    if (e instanceof SplitBlocked) {
      if (e.reason === 'duplicate_line') return toast(copy.duplicateName);
      if (e.reason === 'too_many_custom') return toast(copy.tooManyLines);
      if (e.reason === 'unlink_pending') return toast(copy.splitPending);
    }
    toast(copy.failed);
  };
  const run = async (job: () => Promise<void>) => {
    if (busy || offline()) return;
    setBusy(true);
    try {
      await job();
    } catch (e) {
      failed(e);
    } finally {
      setBusy(false);
    }
  };
  // 지출 추가 한 화면 열기(W-01e): 지금 스크롤 자리를 기억해 닫으면 그 자리로
  const openSpendForm = (o: {
    name: string;
    chip: string | null;
    first: boolean;
    custom?: boolean;
  }) => {
    scrollAt.current = window.scrollY;
    setSpendForm({ ...o, custom: !!o.custom });
    window.scrollTo(0, 0);
  };
  const closeSpendForm = () => setSpendForm(null);
  const bandOrShort = (v: number) => (v < 0 ? ('short' as const) : amountBand(v));
  // 32 4-6 둘이 같이 고치기(S5-07): 합쳐서 공동 월급 계획을 연결된 상대와 같이 쓰면(상대에게 알림이 감)
  const shared = sp.couple_state === 'connected';
  const sharedChanged = () => {
    if (shared) track('shared_item_changed', { item_type: 'split', linked: true });
  };
  // 2026-12-04 사용자 결정 ‘확인창 기준’: Toast ‘되돌리기’는 전부 없앰(지우기·떠나기는 확인창, 값 수정은 그냥 저장)

  const change = (
    l: SplitLine,
    amount: number,
    rawName: string,
    from?: 'saving_detail',
    owner?: LineOwnerSide,
    memo?: string,
    starter?: number,
  ) =>
    run(async () => {
      const d = draftOf(l.id);
      if (!d) return setSheet(null);
      const renamed = l.kind === 'custom' && rawName !== '' && rawName !== l.name;
      // ‘같이’ 줄 두 칸(2026-12-07 ADR 0013): 총액이 같아도 사람별 몫이 바뀌면 바뀐 것
      const curStarter = l.starter_amount ?? Math.floor(l.amount / 2);
      const starterMoved = starter !== undefined && starter !== curStarter;
      const moved = amount !== l.amount || starterMoved;
      // 2026-12-03 메모(지출 줄만): 빈 글자면 지움
      const memoed = memo !== undefined && (memo || null) !== (l.memo ?? null);
      const oldOwner = ownerOf(l);
      const newOwner = owner === undefined ? oldOwner : ownerIdOf(owner);
      const ownerMoved = newOwner !== oldOwner;
      // 저축·투자 누구 몫은 항목(goal)의 것이라 템플릿 초안이 아니라 바로 저장한다(모든 템플릿에서 같다).
      // 아직 저장하지 않은 줄은 초안의 new_goal.owner로 들고 있다가 저장할 때 함께 만든다
      if (ownerMoved && l.kind === 'saving' && l.goal_id) {
        await write(() => setSavingOwner(l.goal_id as string, newOwner));
        const side = lineOwnerSide(newOwner, m.id);
        track('split_line_owner_changed', {
          owner: side === 'together' ? 'shared' : side,
          screen_id: 'W-01',
        });
        sharedChanged();
      }
      if (!renamed && !moved && !memoed && !ownerMoved) return setSheet(null);
      draft.set(l.id, {
        ...(moved ? { amount } : {}),
        ...(renamed ? { name: rawName } : {}),
        ...(memoed ? { memo: memo || null } : {}),
        ...(starter !== undefined && moved ? { starter } : {}),
        ...(ownerMoved && l.kind !== 'saving' ? { userId: newOwner } : {}),
        ...(ownerMoved && l.kind === 'saving' && d.newGoal
          ? { newGoal: { ...d.newGoal, owner: newOwner } }
          : {}),
      });
      setSheet(null);
      track('plan_line_changed', {
        line_kind: l.kind,
        field: renamed && moved ? 'both' : renamed ? 'name' : 'amount',
        direction: amount > l.amount ? 'up' : amount < l.amount ? 'down' : 'same',
        left_band: bandOrShort(left + l.amount - amount),
        joint: true,
        entry: edit ? 'edit' : (from ?? 'receipt'),
      });
      // 2026-12-16: 저장은 머리 ‘저장하기’에서 한 번에 하므로 줄마다 Toast를 띄우지 않는다
      // (화면이 눈에 보이게 바뀌어 결과가 이미 보인다, 확인창 기준 ‘Toast는 예전보다 적게’)
    });

  const add = (
    name: string,
    chip: string | null,
    amount: number,
    first = false,
    owner: string | null = null,
    memo?: string,
    // ‘같이’ 줄의 시작한 사람 몫(2026-12-07 ADR 0013). 없으면 서버가 절반으로 둠
    starter?: number | null,
    art?: PickArtKey,
  ) =>
    run(async () => {
      if (!split) return;
      // 직접 추가 줄(2026-11-28 생활비 기본 줄 없앰). W-01e 이름 칩으로 만든 줄은 그 묶음(category)
      const category = chip ? (spendChipCategory(chip) ?? null) : null;
      // 직접 정하기 아이콘(2026-12-18): ‘직접 정하기’ 이름 시트에서 고른 것만(칩으로 만든 줄은 칩 그림)
      draft.add({
        kind: 'custom',
        name,
        amount,
        category,
        userId: owner,
        memo: memo || null,
        ...(starter != null ? { starter } : {}),
        art: art ?? null,
      });
      setSpendForm(null);
      track('plan_line_added', {
        source: chip ? 'chip' : 'text',
        chip,
        amount_band: amountBand(amount),
        joint: true,
        ...(first ? { first_ask: true } : {}),
      });
    });

  // 머리 ‘저장하기’: 초안을 한 번에(서버 save_template_lines, 한 트랜잭션).
  // 상대가 먼저 바꿨으면 아무것도 저장하지 않고 새로 받아올지 묻는다(2026-12-16 사용자 결정)
  const payload = (): TemplateLineSave[] => draftLines.map(toSave);
  const save = () =>
    run(async () => {
      if (!split || draft.version === null || !dirty) return;
      try {
        // 저축·투자 줄의 누구 몫은 항목(goal) 것이라 save_template_lines가 아니라 항목 주인 바꾸기로(W-10 ‘확인’)
        const owners = draftLines.flatMap((d) => {
          const b = draft.base.find((x) => x.key === d.key);
          return d.kind === 'saving' && d.goalId && b && (d.userId ?? null) !== (b.userId ?? null)
            ? [{ goal: d.goalId, owner: d.userId ?? null }]
            : [];
        });
        await write(async () => {
          await saveTemplateLines(split.id, draft.version as number, payload());
          for (const o of owners) await setSavingOwner(o.goal, o.owner);
        });
      } catch (e) {
        if (e instanceof StaleTemplate) return setStale(true);
        throw e;
      }
      draft.clear();
      setEdit(false);
      track('plan_saved', { lines_count: draftLines.length, joint: true });
      sharedChanged();
      toast(copy.templateSaved);
    });

  // 2026-12-04 사용자 결정: 줄 지우기·그만 모으기는 이 화면이 아니라 줄 상세(지출 W-01d, 저축·투자 W-10) 맨 아래에서
  // 확인창과 함께(여기 있던 지우기 버튼·그만 모으기 Modal·되돌리기 Toast는 없앰)

  // 편집 모드 순서: 같은 묶음 안에서만.
  // 2026-11-27 ‘대분류 안 소분류’: 지출 묶음(생활비, 주거 …) 순서대로 모으고 묶음 없는 줄은 맨 아래(core groupSpendLines)
  const spendGrouped = groupSpendLines(spendLines);
  const spendBlocks = [...spendGrouped.groups.map((g) => g.lines), spendGrouped.rest];
  const moveIn = (group: SplitLine[]) => (from: number, to: number) => {
    const ids = group.map((l) => l.id);
    const [id] = ids.splice(from, 1);
    if (!id) return;
    ids.splice(to, 0, id);
    const pick = (g: SplitLine[]) => (g[0] && g[0].id === group[0]?.id ? ids : g.map((l) => l.id));
    // 순서도 초안에 담는다(저장해야 반영, 2026-12-16)
    draft.order([...pick(savingLines), ...spendBlocks.flatMap(pick)]);
  };
  /**
   * 묶음(대분류)끼리 순서 바꾸기(2026-12-16 사용자 결정 “주거 생활비 등 대분류끼리도 순서 바꿀 수 있으면
   * 좋을 듯”): 그 묶음 줄을 **블록째** 앞뒤로 옮긴다. 묶음 차례는 첫 줄이 나온 차례라(core groupSpendLines)
   * 줄 차례만 바꾸면 묶음 차례도 따라 바뀐다 — 묶음 차례를 담을 열이 따로 없다
   */
  const moveGroup = (from: number, to: number) => {
    const blocks = spendGrouped.groups.map((g) => g.lines);
    if (to < 0 || to >= blocks.length) return;
    const [b] = blocks.splice(from, 1);
    if (!b) return;
    blocks.splice(to, 0, b);
    draft.order([
      ...savingLines.map((l) => l.id),
      ...blocks.flatMap((g) => g.map((l) => l.id)),
      ...spendGrouped.rest.map((l) => l.id),
    ]);
  };
  // 순서 바꾸기 ‘완료’: 순서는 이미 초안에 있으니 상태만 끈다(저장은 머리 ‘저장하기’)
  const finish = () => {
    setEdit(false);
    if (savingLines.length + spendLines.length > 1)
      track('plan_reordered', { sections: 'both', lines_count: lines.length, joint: true });
  };

  // ── 공유(이미지) ─────────────────────────────────────────────────────
  const legend = [
    { kind: 'saving' as const, text: copy.legendSaving(ratio.saving) },
    { kind: 'spend' as const, text: copy.legendSpend(ratio.spend) },
    ratio.free === null
      ? { kind: 'free' as const, text: copy.legendShort(won(left)), short: true }
      : { kind: 'free' as const, text: copy.legendFree(ratio.free) },
  ];
  // 공유 이미지(2026-11-19, 2026-11-26 화면과 같은 가운데 도넛 + 아래 세로 목록): W-01 요약 카드 모양(월급, 한 문장, 도넛 + ● 범례) + 저축·투자·지출 줄 목록 + 워드마크.
  // 금액 가리기·공개 범위는 화면과 같은 값(won, nameOf)을 그대로 씀
  // 저축·투자 줄 보조 줄은 화면과 같은 글(“모은 금액 1,140만 원, 목표 금액의 22%”, 금액 가리기 포함): rowsOf의 note
  const share = async () => {
    if (sharing) return;
    setSharing(true);
    const savingNotes = new Map(rowsOf(savingLines).map((r) => [r.id, r.note]));
    const model: PlanImageModel = {
      label: copy.incomeRow,
      amount: won(income),
      // 2026-11-26 화면과 같은 문장: 퍼센트만 700 chart-save, 넘친 금액만 danger(나머지 ink)
      sentence: summary.empty
        ? [{ text: `${copy.summaryEmpty[0]} ${copy.summaryEmpty[1]}` }]
        : showChart && summary.over
          ? [
              { text: copy.overPlan[0] },
              { text: won(-summary.left), tone: 'over' },
              { text: copy.overPlan[1] },
            ]
          : !showChart || summary.noSaving
            ? []
            : [
                { text: copy.summarySaving[0] },
                { text: copy.summaryPct(summary.share), tone: 'save' },
                { text: copy.summarySaving[1] },
              ],
      chart: showChart,
      table: showChart ? undefined : [{ ...remaining, value: won(remaining.value) }],
      bar: [
        { kind: 'saving', percent: summary.bar.saving },
        { kind: 'spend', percent: summary.bar.spend },
        { kind: 'free', percent: summary.bar.free },
      ],
      // 2026-11-26 화면과 같은 범례: 금액 열 없이 오른쪽 값 하나(저축·투자·지출 퍼센트, 미계획은 금액, 넘치면 금액만 danger)
      legend: [
        { kind: 'saving', name: copy.savingGroup, value: `${ratio.saving}%` },
        { kind: 'spend', name: copy.spendGroup, value: `${ratio.spend}%` },
        // 2026-11-26 사용자 결정: 미계획이 0원이면 범례 줄 없음(넘치거나 남을 때만)
        ...(left !== 0
          ? [
              {
                kind: 'free' as const,
                name: copy.legendFreeName,
                value: won(left),
                short: summary.over,
              },
            ]
          : []),
      ],
      sections: [
        { title: copy.savingGroup, subtotal: won(savingSum), ls: savingLines },
        // 화면과 같은 순서: 용돈 → 지출 묶음(생활비 …) → 묶음 없는 줄
        { title: copy.spendGroup, subtotal: won(spendSum), ls: spendBlocks.flat() },
      ]
        .filter((x) => x.ls.length > 0)
        .map(({ ls, ...x }) => ({
          ...x,
          rows: ls.map((l) => ({
            name: nameOf(l),
            amount: won(l.amount),
            sub: savingNotes.get(l.id),
          })),
        })),
    };
    try {
      const r = await sharePlan(model, copy.imageName(todayKst()));
      track('plan_shared', { result: r, masked, whose });
      if (r === 'downloaded') toast(copy.imageSaved);
    } catch {
      track('plan_shared', { result: 'failed', masked, whose });
      toast(copy.failed);
    } finally {
      setSharing(false);
    }
  };

  // ── 화면 ────────────────────────────────────────────────────────────
  const rowsOf = (group: SplitLine[]): ReceiptLine[] =>
    group.map((l) => {
      // 2026-12-17(ADR 0015): ‘누구 몫’은 표시일 뿐 — 모든 줄을 누구나 고친다(남의 몫 잠금 없앰).
      // 저축·투자 줄(2026-11-19 시안): 오른쪽 굵은 금액 + 이름 아래 보조 한 줄 “모은 금액 1,240만 원, 목표 금액의 62%”
      // + 목표 금액이 있으면 4px 진행 막대. 자동 줄은 보조 줄 끝 “자동으로 나가요”.
      // 눌러서 W-10 상세로(편집하기 중에는 금액 시트). 같이 모으기에 든 저금은 내 몫만
      const si =
        l.kind === 'saving' && l.goal_id && !edit && saving.ready
          ? saving.byId(l.goal_id)
          : undefined;
      // 2026-12-17: 저축·투자 줄 보조 줄(모은 금액)은 없앰. 메모가 있으면 그것만 보조 줄로
      const memo = l.memo?.trim() || (si ? (si.goal.memo?.trim() ?? undefined) : undefined);
      const note = joinLineNote(undefined, [memo]);
      // ‘같이’ 줄(연결)은 오른쪽 금액 아래 사람별 금액 한 줄(시작한 사람 먼저, 2026-12-07 ADR 0013)
      const amountSub =
        connected && ownerOf(l) == null
          ? (() => {
              const starterAmt = l.starter_amount ?? Math.floor(l.amount / 2);
              const starterName = starterId === m.id ? myName : partnerName;
              const joinerName = starterId === m.id ? partnerName : myName;
              return copy.lineShareSub(
                starterName,
                won(starterAmt),
                joinerName,
                won(l.amount - starterAmt),
              );
            })()
          : undefined;
      const name = nameOf(l);
      return {
        id: l.id,
        art: artOf(l),
        name,
        amount: won(l.amount),
        amountSub,
        owner: ownerTag(l),
        label: si
          ? spoken(ownerSpoken(l, copy.savingRowLabel(name, won(l.amount))))
          : spoken(ownerSpoken(l, copy.rowLabel(name, won(l.amount)))),
        fresh: l.id === fresh,
        note,
        // 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 진행 막대는 없앰
        // 2026-11-26 ‘W-01 정리 A안’: 누르면 열리는 줄은 모두 오른쪽 ›, 금액 끝선을 한 줄로.
        // 2026-12-04 사용자 제보 “목돈 눌렀을 때랑 관리비 눌렀을 때랑 이동 경로가 다름”: 저축·투자 줄도 지출 줄처럼
        // 금액 시트를 연다(시트 안 ‘자세히 보기’가 W-10으로). 2026-12-17(ADR 0015): 모든 줄을 누구나 고친다.
        go: !!(si && l.goal_id) || canEdit,
        onOpen: canEdit
          ? () => {
              if (!offline()) setSheet({ line: l });
            }
          : si && l.goal_id
            ? () => nav(savingPaths.item(l.goal_id as string), { state: { templateId: split?.id } })
            : undefined,
      };
    });
  // 순서 바꾸기 상태(2026-11-26, 예전 편집 모드)에도 줄 지우기 버튼이 없음: 지우기는 줄 상세에서만(2026-12-04)
  const orderRows = (ls: SplitLine[]) => rowsOf(ls);
  const rowLabels = {
    handle: copy.handle,
    up: copy.moveUp,
    down: copy.moveDown,
    moved: copy.moved,
    remove: copy.remove,
    removeLabel: copy.removeLabel,
  };
  const customs = serverLines.filter((l) => l.kind === 'custom').length;
  // ── 요약 카드 월급(20 W-01 3·3b, 2026-11-19 사용자 결정): 큰 금액 + 연필을 누르면 월급 금액 시트(내 월급만, S-11과 같은 저장 길
  // schedule_salary_change 이번 달부터). 합계 아래 한 줄에 겹친 프로필 사진과 사람별 금액을 표시한다.
  const twoPeople = !!p;
  const myIncomeName = twoPeople ? copy.incomeRowOf(m.nickname ?? '') : copy.incomeRow;
  const openMoneyIn = () => nav(togetherPaths.moneyInList);
  const openIncome = () => {
    if (offline()) return;
    track('salary_line_edit_opened', { joint: true, was_zero: (m.monthly_income ?? 0) === 0 });
    setSheet({ income: true });
  };
  const canEditIncome = !edit;
  const incomePeople =
    twoPeople && p
      ? [m, p].map((x) => {
          const mineRow = x.id === m.id;
          const name = x.nickname || (mineRow ? copy.ownerMeFallback : copy.partnerFallback);
          const incomeName = copy.incomeRowOf(name);
          // 2026-12-16 코덱스 ‘입금 → 수입’: 사람 줄 금액은 월 수입 + 이번 사이클에 더 들어온 수입
          const value = (x.monthly_income ?? 0) + extraIncomeOf(x.id);
          return {
            id: `income-${x.id}`,
            name,
            amount: shown(won(value)),
            // 2026-12-17 사용자 결정 “밑줄 경로 없애고”: 내 줄도 누를 수 없어 ‘금액 고치기’를 뺌
            label: spoken(copy.rowLabel(incomeName, won(value))),
            art: (
              <PersonDot
                name={x.nickname ?? ''}
                starter={x.id === starterId}
                userId={x.id}
                size="sm"
              />
            ),
            note: !mineRow && value === 0 ? copy.incomeByPartner(name) : undefined,
            // 2026-12-17 사용자 결정 “밑줄 경로 없애고”: 사람 줄은 보여 주기만(고치기는 수입 기록에서)
          };
        })
      : undefined;
  const saveIncome = (v: number, day: number | 'last' | null) =>
    run(async () => {
      const old = m.monthly_income ?? 0;
      const thisMonth = todayKst().slice(0, 7);
      const refresh = () =>
        Promise.all(salaryChangeKeys.map((k) => qc.invalidateQueries({ queryKey: k })));
      if (day !== null)
        await updateMe({ payday: day === 'last' ? null : day, payday_last: day === 'last' });
      if (v === old) {
        await refresh();
        return setSheet(null);
      }
      await scheduleSalaryChange({ amount: v, from: thisMonth, until: null });
      track('fact_value_changed', {
        field: 'income',
        change_band: changeBand(old, v),
        source_screen: 'W-01',
      });
      await refresh();
      setSheet(null);
      toast(copy.incomeSaved);
    });

  const sheetLine = sheet && 'line' in sheet ? sheet.line : null;
  const sheetIncome = !!sheet && 'income' in sheet;
  // ‘같이’ 줄(연결)이면 금액 시트에 내 몫·상대 몫 두 칸(2026-12-07 ADR 0013)
  const sheetShares =
    sheetLine && connected && ownerOf(sheetLine) == null
      ? (() => {
          const s = lineShares(sheetLine, { me: m.id, starterId });
          return s ? { ...s, myName, partnerName, iAmStarter: starterId === m.id } : undefined;
        })()
      : undefined;
  const sheetEl = sheetLine ? (
    <PlanSheet
      title={copy.lineAmount(nameOf(sheetLine))}
      // 2026-12-16 사용자 결정 “항목 바텀 모달에 항목 이름 앞에도 항목 이모지”: W-01 줄과 같은 칩 그림
      titleArt={(() => {
        const art = artOf(sheetLine);
        return art ? <Illustration name={art} className="hg-sheet__art" /> : undefined;
      })()}
      amount={sheetLine.amount}
      shares={sheetShares}
      ownerName={(() => {
        const o = connected ? ownerOf(sheetLine) : null;
        return o == null ? undefined : o === m.id ? myName : partnerName;
      })()}
      name={sheetLine.name ?? undefined}
      // 2026-12-04 사용자 결정 “지출 세부 항목 바텀시트가 저축·투자 것과 다름, 통일해 줘”:
      // 두 시트 모두 금액 + ‘상세 보기’ 하나. 이름·메모·누구 몫·지우기는 각 상세 화면(W-01d·W-10)으로
      left0={left + sheetLine.amount}
      masked={masked}
      confirmLabel={copy.ok}
      busy={busy}
      onClose={() => setSheet(null)}
      onConfirm={(v, n, who, memo, starter) =>
        void change(
          sheetLine,
          v,
          n,
          sheet && 'line' in sheet ? sheet.from : undefined,
          who,
          memo,
          starter,
        )
      }
      // 2026-12-29 사용자 결정: 기존 항목 금액 시트에는 ‘월 수입 고치기’ 버튼을 두지 않는다(초과 안내와 ‘확인’ 막기는 그대로).
      // 월 수입은 요약 ‘월 수입 입력하기’·`?income=1`(W-11·W-10)·W-01e에서 고친다
      // 2026-12-16 사용자 결정 “상세보기로 통일”: 어떤 줄이든 ‘상세 보기’ 하나.
      // 아직 저장하지 않은 줄도 줄 상세(W-01d)가 초안 값으로 그린다(저축·투자는 항목이 있어야 W-10으로 감)
      onItem={
        sheetLine.kind === 'saving' && sheetLine.goal_id
          ? () => nav(savingPaths.item(sheetLine.goal_id ?? ''), { state: { templateId: split?.id } })
          : () => nav(salaryPaths.line(sheetLine.id))
      }
      // 2026-12-17 사용자 결정: 시트에서도 바로 지운다. 초안에서만 빠지고 ‘저장하기’에서 지워진다(저축·투자는 이 템플릿에서만 빠짐)
      // 2026-12-17 사용자 결정 “항목 지우기 했을 때 컨펌창 떠야 함”: 초안에서 빼는 것도 공통 확인창으로
      // 묻는다(확인창 기준 ① 지우기는 늘 묻는다). 실제로 서버에서 지워지는 것은 ‘저장하기’ 때다
      // 2026-12-17 사용자 결정 “항목 지우기 했을 때 컨펌창 떠야 함”: 초안에서 빼는 것도 공통 확인창으로
      // 묻는다(확인창 기준 ① 지우기는 늘 묻는다). 실제로 서버에서 지워지는 것은 ‘저장하기’ 때다.
      // 시트를 먼저 닫고 묻는다 — 시트 위에 확인창을 겹치면 시트 덮개가 확인창 버튼을 가린다
      onRemove={() => {
        const id = sheetLine.id;
        const name = nameOf(sheetLine);
        setSheet(null);
        removeAsk.ask(
          name,
          () => draft.remove(id),
          checkedLines.has(id) ? sharedCopy.removeCheckedBody : undefined,
        );
      }}
    />
  ) : sheetIncome ? (
    <IncomeSheet
      title={copy.lineAmount(myIncomeName)}
      // 2026-12-16 사용자 결정 “냥 월 수입 금액같이 이름 나오는 곳에도 동일하게”: 제목 앞 사람 사진
      titleArt={<PersonDot name={myName} starter={starterId === m.id} userId={m.id} size="sm" />}
      amount={m.monthly_income ?? 0}
      planned={savingSum + spendSum}
      others={p?.monthly_income ?? 0}
      askDay={!m.payday && !m.payday_last && !m.payday_none}
      masked={masked}
      busy={busy}
      onClose={() => setSheet(null)}
      onConfirm={(v, day) => void saveIncome(v, day)}
    />
  ) : null;

  // 머리 이동 링크 ‘이번 달 월급 체크 ›’는 2026-11-19 사용자 결정으로 없앰(W-02로는 홈 월급 상자·서랍)

  // 2026-12-03 사용자 결정 “통장 잔액과 맞추기, 수입 기록, 추천값으로 다시 채우기 기능 제거”:
  // ⋯ 메뉴에서 셋을 뺐다. 수입 기록(W-20b)은 없애지 않고 요약의 ‘월급 ›’이 입구가 된다(같은 날 결정)
  const summary = planSummary({
    income,
    saving: savingSum,
    spend: spendSum,
    lines: savingLines.length + spendLines.length,
  });
  // 2026-12-18 사용자 결정 “미계획이랑 남은 금액을 통합해서, 미계획 자리에 냥·댕처럼 각각 나눠진 걸로”:
  // 사람마다 ‘제 월 수입 − 제가 낼 줄 금액 합’(core `leftoverMine`)을 **미계획 범례 줄 오른쪽**에 둔다.
  // 따로 두던 ‘남은 금액’ 묶음은 없앴다(2026-12-17에 만든 자리)
  const remainValues =
    twoPeople && p && summary.chart
      ? [m, p].map((x) => ({
          id: `remain-${x.id}`,
          name: x.nickname || (x.id === m.id ? copy.ownerMeFallback : copy.partnerFallback),
          value: leftoverMine(x.monthly_income ?? 0, lines, { me: x.id, starterId }),
        }))
      : undefined;
  const remains = remainValues?.map((x) => ({
    id: x.id,
    name: x.name,
    amount: shown(won(x.value)),
    short: x.value < 0,
  }));
  const showChart = summary.chart;
  const remaining = { key: 'free', name: copy.legendFreeName, value: left, short: summary.over };
  // 빈 지출 카드: 고정지출·생활비·직접 추가 줄이 하나도 없을 때(용돈·보내기 줄은 셈하지 않음). ‘+ 지출 추가’가 W-01e를 첫 달 칩(월세 …)으로 엶(spendAsk)
  const spendEmpty = !edit && canEdit && !spendLines.some((l) => l.kind === 'custom');
  if (spendEmpty && !spendAsk) setSpendAsk(true);
  // 줄이 하나도 없으면(저축·투자도 지출도 0개, 월급 금액과 상관없이) 맨 아래 ‘편집하기’·‘공유하기’·‘추천값으로 다시 채우기’를 숨김(2026-11-19 사용자 결정)
  const planEmpty = savingLines.length === 0 && spendLines.length === 0;
  // 순서 바꾸기는 같은 묶음 안에서만이라, 줄이 둘 이상인 묶음이 하나라도 있어야 바꿀 게 있다
  // (2026-12-04 사용자 제보: 저축·투자 1줄 + 지출 1줄이면 합이 2라도 옮길 곳이 없는데 메뉴에 보였음)
  const reorderable = [savingLines, ...spendBlocks].some((g) => g.length >= 2);
  const emptyNote = <p className="hg-plancard__empty">{copy.groupEmpty}</p>;
  // 2026-11-26 ‘W-01 정리 A안’: 흩어진 동작 입구(머리 ‘편집’, 저축·투자 묶음 ⋯, 맨 아래 ‘공유하기’·‘추천값으로 다시 채우기’)를
  // 머리 오른쪽 ⋯ 하나(화면 읽기 “더 보기”)로 모음. 좁은 창 = 앱 머리 오른쪽, 넓은 창 = 제목 줄. 편집 중에는 없음(‘완료’)
  // 이번 달 쓰는 템플릿이 아니면 맨 위에 ‘이번 달 이 템플릿 쓰기’(2026-12-03 ADR 0012 결정 5)
  const useThis = () =>
    void (async () => {
      if (offline() || busy || !split) return;
      setBusy(true);
      try {
        await write(() => pickPlanTemplate(split.id));
        track('plan_template_used', { count: joints.length, from: 'plan' });
        toast(copy.templateUsed(planTemplateLabel(split)));
      } catch {
        toast(sharedCopy.saveFailed);
      } finally {
        setBusy(false);
      }
    })();
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: ⋯ 자리에 ‘저장하기’를 두고(변경사항이 있을 때만 활성),
  // ⋯ 안에 있던 기능(이번 달 이 템플릿 쓰기 / 순서 바꾸기 / 공유하기)은 화면 맨 아래 작은 글자 버튼으로 내렸다.
  // 순서 바꾸기 중에는 예전처럼 ‘완료’
  const bottomActions = edit
    ? // 2026-12-16 사용자 결정 “순서바꾸기할 때 완료 버튼은 다른 곳으로 배치해야겠다”: 머리 오른쪽은
      // ‘저장하기’ 자리로 두고(순서도 저장해야 반영된다), ‘완료’는 맨 아래 버튼 묶음 자리로 내린다
      [{ label: copy.editDone, icon: 'check' as const, onSelect: finish }]
    : [
        ...(!isCurrent && canEdit ? [{ label: copy.templateUse, onSelect: useThis }] : []),
        // 2026-12-03 사용자 결정 “순서 바꿀 항목이 없거나 1개일 때 비활성화”: 줄이 둘 이상일 때만 보임
        ...(reorderable && canEdit
          ? [{ label: copy.reorder, icon: 'arrows-down-up' as const, onSelect: () => setEdit(true) }]
          : []),
        // 2026-12-16 사용자 결정 “공유하기 앞에는 어울리는 이모지” → “설정 같은 이모지 스타일로”(사용자가 보낸 그림: 종이비행기):
        // 색 이모지가 아니라 설정 화면과 같은 Phosphor 선 아이콘(그림 원칙 ‘UI 아이콘은 Phosphor’)
        ...(!planEmpty
          ? [{ label: copy.share, icon: 'paper-plane-tilt' as const, onSelect: () => void share() }]
          : []),
      ];
  const bottomBar =
    bottomActions.length > 0 ? (
      // 2026-12-16 사용자 결정 “순서바꾸기 공유하기는 칩이나 버튼 형식이 낫겠다 사이즈는 작게”:
      // 글자 버튼 대신 작은 회색 보조 버튼(Button sm, 보이는 높이 32, 누르는 칸 44)
      <p className="hg-planfoot">
        {bottomActions.map((a) => (
          <Button key={a.label} size="sm" onClick={a.onSelect}>
            {'icon' in a && a.icon ? <Icon name={a.icon} size={16} /> : null}
            {a.label}
          </Button>
        ))}
      </p>
    ) : null;
  // 2026-12-16 사용자 결정 “저장하기는 프라이머리 색상이 낫지 않나”: 머리 자리라 채운 버튼이 아니라
  // 오렌지 글자(accent-app-text, 대비 예외 ‘14px 이상 짧은 말’). 변경사항이 없으면 평소 회색으로 흐려진다
  const saveAction = (cls: string) =>
    canEdit ? (
      <button
        type="button"
        className={`${cls} hg-headaction--save`}
        // 2026-12-16 사용자 결정: 순서 바꾸기 중에는 순서 관련 버튼만 쓴다(‘완료’ 뒤에 저장)
        disabled={!dirty || busy || edit}
        aria-busy={busy || undefined}
        onClick={() => void save()}
      >
        {copy.templateSave}
      </button>
    ) : undefined;
  const column = (
    <div key="l" className="hg-stack">
      {/* 2026-11-26 사용자 결정: ‘편집’ 모드 대신 ‘순서 바꾸기’ 상태. ‘완료’는 머리 오른쪽(⋯ 자리), 본문 머리 줄은 없음 */}
      {edit ? null : (
        <>
          {pending && (
            <p className="hg-q__help" style={{ margin: 0 }}>
              {copy.splitPending}
            </p>
          )}
        </>
      )}
      {
        <PlanStage label={copy.splitTitle}>
          <PlanSummary
            label={copy.incomeRow}
            amount={shown(won(displayedIncome))}
            // 2026-12-17 사용자 결정 “8,700,000원에 밑줄로 경로 만들자 클릭하면 수입 기록 화면으로 이동”
            onAmount={canEditIncome ? { label: copy.moneyInList, onClick: openMoneyIn } : undefined}
            people={incomePeople}
            empty={
              summary.empty
                ? {
                    title: (
                      <>
                        {copy.summaryEmpty[0]}
                        <br />
                        {copy.summaryEmpty[1]}
                      </>
                    ),
                    action: canEditIncome
                      ? { label: copy.summaryEmptyAction, onClick: openIncome }
                      : undefined,
                  }
                : undefined
            }
            // 계획이 월급보다 많으면(입력 없이 넘은 상태: 월급이 줄었거나 상대 월급 변화·해제) “계획이 월급보다 250,000원 많아요”,
            // 2026-11-26 사용자 결정: 빨강은 금액만(.hg-over), 나머지는 평소 굵은 문장 색. 줄이 하나도 없으면 도넛·범례 없이 문장만
            title={
              // 2026-11-26 사용자 결정: 저축·투자가 0원일 때 “월급을 어떻게 나눌지 정해 보세요”는 없앰(막대·범례만).
              // 2026-12-04 사용자 결정 “블러 다 빼고”: 줄이 없을 때 흐린 임의 값 미리보기도 없앰
              showChart && !summary.empty && summary.over ? (
                <>
                  {copy.overPlan[0]}
                  <span className="hg-over">{shown(won(-summary.left))}</span>
                  {copy.overPlan[1]}
                </>
              ) : undefined
              // 2026-12-16 사용자 결정으로 “월 수입의 17%를 모으고 있어요” 문장은 없앴다.
              // 월 수입을 넘겼을 때의 경고 문장만 남는다(공유 이미지 문장은 그대로)
            }
            bar={
              showChart
                  ? [
                      { kind: 'saving', percent: summary.bar.saving },
                      { kind: 'spend', percent: summary.bar.spend },
                      { kind: 'free', percent: summary.bar.free },
                    ]
                  : undefined
            }
            barLabel={spoken(copy.ratioLabel(ratio.saving, ratio.spend, legend[2]?.text ?? ''))}
            legend={
              showChart
                  ? [
                      // 2026-11-26 ‘W-01 정리 A안’: 범례는 금액 없이 이름 + 회색 퍼센트(금액 가리기에도 그대로).
                      // 미계획만 퍼센트 대신 금액(“0원”, 모자라면 “−300,000원” 빨강)
                      { kind: 'saving', name: copy.savingGroup, percent: ratio.saving },
                      { kind: 'spend', name: copy.spendGroup, percent: ratio.spend },
                      // 2026-11-26 사용자 결정: 미계획이 0원이면 범례 줄 없음(넘치거나 남을 때만)
                      // 2026-12-18 사용자 결정: 미계획 줄은 사람별 남은 금액을 오른쪽에 나눠 보여 준다.
                      // 사람별 값이 하나라도 0이 아니면 합이 0원이어도 줄을 둔다(한쪽이 넘고 한쪽이 남는 경우)
                      ...(left !== 0 || remainValues?.some((x) => x.value !== 0)
                        ? [
                            {
                              kind: 'free' as const,
                              name: copy.legendFreeName,
                              amount: shown(won(left)),
                              short: summary.over,
                              people: remains,
                            },
                          ]
                        : []),
                    ]
                  : undefined
            }
            table={showChart ? undefined : [{ ...remaining, amount: shown(won(remaining.value)) }]}
          />
          {/* 2026-11-27 ‘W-01 빈 묶음 A안’: 합계가 0원이면 머리 합계를 숨김(저축·투자·지출 공통) */}
          <PlanCard
            id="saving"
            title={copy.savingGroup}
            sum={savingSum !== 0 ? shown(won(savingSum)) : undefined}
            // 2026-12-03 사용자 결정: ‘+ … 추가’는 묶음 머리 오른쪽 + 아이콘 하나(묶음 끝 줄은 없앰)
            // 2026-12-16 사용자 결정 “순서바꾸기 눌러진 상태에서는 순서바꾸기 관련 버튼 외 다른 버튼들은
            // 비활성화 시키자”: 순서 바꾸기 중에는 ‘+ 추가’를 두지 않는다
            add={
              canEdit && !edit
                ? {
                    label: copy.addItemInReceipt,
                    // 오프라인이면 W-11로 가지 않음(20 W-01 ‘오프라인’, S5-08)
                    onClick: () => {
                      if (!offline()) nav(`${savingPaths.add}?from=split`);
                    },
                  }
                : undefined
            }
          >
            <ReceiptRows
              label={copy.savingGroup}
              lines={orderRows(savingLines)}
              edit={edit}
              onMove={edit ? moveIn(savingLines) : undefined}
              labels={rowLabels}
            />
            {/* 2026-12-03: 줄이 없으면 ‘아직 없어요’ 한 줄 */}
            {!edit && savingLines.length === 0 && closed.length === 0 && emptyNote}
            {/* 그만 모은 저축·투자(옛 W-13 맨 아래와 같음): 접힌 줄, 펼치면 이름 + 모은 금액 → W-10 */}
            {!edit && closed.length > 0 && (
              <button
                type="button"
                className="hg-foldrow"
                aria-expanded={fold}
                onClick={() => setFold((x) => !x)}
              >
                <span>{copy.closedFold(closed.length)}</span>
                <Icon name={fold ? 'chevron-up' : 'chevron-down'} size={16} />
              </button>
            )}
            {!edit &&
              fold &&
              closed.map((g) => (
                <ListRow
                  key={g.id}
                  label={g.name}
                  onClick={() => nav(savingPaths.item(g.id), { state: { templateId: split?.id } })}
                />
              ))}
          </PlanCard>
          <PlanCard
            title={copy.spendGroup}
            sum={spendSum !== 0 ? shown(won(spendSum)) : undefined}
            add={
              canEdit && !edit && customs < MAX_CUSTOM
                ? {
                    label: copy.addSpend,
                    onClick: () => {
                      if (offline()) return;
                      openSpendForm({ name: '', chip: null, first: spendAsk });
                    },
                  }
                : undefined
            }
          >
            {/* 2026-11-27 ‘대분류 안 소분류’: 묶음 소제목(13/400 slate) + 소계, 그 아래 그 묶음 줄 */}
            {spendGrouped.groups.map((g, gi) => {
              const title = copy.spendCategoryNames[g.category];
              return (
                <div key={g.category} className="hg-plancard__sub">
                  <p className="hg-plancard__subhead">
                    <span>{title}</span>
                    {/* 2026-12-16 사용자 결정: 순서 바꾸기 중에는 묶음도 위아래로 통째로 옮긴다 */}
                    {edit && spendGrouped.groups.length > 1 ? (
                      <span className="hg-plancard__submove">
                        <IconButton
                          icon="chevron-up"
                          label={copy.groupMoveUp(title)}
                          ghost
                          disabled={gi === 0}
                          onClick={() => moveGroup(gi, gi - 1)}
                        />
                        <IconButton
                          icon="chevron-down"
                          label={copy.groupMoveDown(title)}
                          ghost
                          disabled={gi === spendGrouped.groups.length - 1}
                          onClick={() => moveGroup(gi, gi + 1)}
                        />
                      </span>
                    ) : (
                      <span>{shown(won(g.lines.reduce((t, l) => t + l.amount, 0)))}</span>
                    )}
                  </p>
                  <ReceiptRows
                    label={title}
                    lines={orderRows(g.lines)}
                    edit={edit}
                    onMove={edit ? moveIn(g.lines) : undefined}
                    labels={rowLabels}
                  />
                </div>
              );
            })}
            <ReceiptRows
              label={copy.spendGroup}
              lines={orderRows(spendGrouped.rest)}
              edit={edit}
              onMove={edit ? moveIn(spendGrouped.rest) : undefined}
              labels={rowLabels}
            />
            {!edit && spendLines.length === 0 && emptyNote}
          </PlanCard>
        </PlanStage>
      }
      {/* 2026-12-16: ⋯에 있던 기능들(이번 달 이 템플릿 쓰기·순서 바꾸기·공유하기)은 맨 아래 작은 글자 버튼 */}
      {bottomBar}
    </div>
  );
  if (spendForm)
    return (
      <W01eSpendAdd
        taken={spendLines.map((l) => nameOf(l))}
        initial={spendForm}
        left0={left}
        masked={masked}
        busy={busy}
        onBack={closeSpendForm}
        onFixIncome={() => {
          closeSpendForm();
          openIncome();
        }}
        owner={showOwner ? { partnerName, myName } : undefined}
        onConfirm={(o) => {
          if (spendLines.some((l) => nameOf(l) === o.name)) return toast(copy.duplicateName);
          // ‘같이’ 두 칸이면 사람별 금액을 총액 + 시작한 사람 몫(starter)으로 바꿔 담는다(2026-12-07 ADR 0013)
          const sv =
            o.shares && me.data ? sharesToSave(o.shares, { me: me.data.id, starterId }) : null;
          void add(
            o.name,
            o.chip,
            sv ? sv.amount : o.amount,
            spendForm.first,
            ownerIdOf(o.owner),
            o.memo,
            sv ? sv.starter : undefined,
            o.art,
          );
        }}
      />
    );
  // 순서 바꾸기 중에도 머리 오른쪽은 ‘저장하기’ 그대로(2026-12-16): 순서도 저장해야 반영되므로
  const headMenu = saveAction('hg-btn hg-headaction');
  const wideHead = saveAction('hg-btn hg-btn--link');
  return (
    <>
      <MainFrame
        current="salary"
        page={{
          // 영수증 제목은 그 템플릿 이름(2026-12-03 ADR 0012. 보관함이 ‘월급 계획 템플릿’ 자리를 가짐)
          title: split ? planTemplateLabel(split) : copy.planTitle,
          actions: wideHead ? <span className="hg-wide-only">{wideHead}</span> : undefined,
        }}
        narrowAction={headMenu}
        // W-02 링크로 열었으면 ‹ = W-02(2026-11-18), 그 밖에는 월급 템플릿(2026-12-03).
        // 2026-12-16: 저장하지 않은 초안이 있으면 먼저 묻는다(확인창 기준 ② 입력하다 화면 떠나기)
        onBack={() => leave.tryLeave(dirty, () => { draft.clear(); back(); })}
        columns={[column]}
      />
      {sheetEl}
      {askFor && <SavingAskSheet onClose={() => setAskFor(null)} />}
      {leave.modal}
      {removeAsk.modal}
      {/* 상대가 먼저 바꿔서 저장하지 못함(서버 stale_template, 2026-12-16 사용자 결정) */}
      {stale && (
        <Modal
          title={copy.staleTitle(partnerName)}
          body={copy.staleBody}
          confirmLabel={copy.staleOk}
          cancelLabel={copy.staleNo}
          tone="primary"
          onConfirm={() => {
            setStale(false);
            draft.clear();
            void qc.invalidateQueries({ queryKey: qk.splits });
          }}
          onCancel={() => setStale(false)}
        />
      )}
    </>
  );
}
