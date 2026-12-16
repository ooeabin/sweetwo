import {
  qk,
  retargetSavingItem,
  saveSplit,
  SavingTargetTooLow,
  updateGoal,
  updateIfUnchanged,
  type Goal,
} from '@sweetwo/api';
import {
  amountBand,
  conflictDecision,
  defaultDeadline,
  formatYm,
  leftover,
  planInputCheck,
  formatWon,
  savingEta,
  savingLate,
  savingNeed,
  thisMonth,
  ymToDate,
  type SplitLineDraft,
  type YearMonth,
} from '@sweetwo/core';
import {
  AmountInput,
  ConflictChoice,
  QuestionLayout,
  QuestionSkeleton,
  ShortText,
  YearMonthField,
} from '@sweetwo/ui';
import { MEMO_MAX } from '../receipt-parts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { useLeaveConfirm } from '../../../shared/confirm';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { salaryPaths, savingPaths } from '../paths';
import { useMe, usePartner, useSplits } from '../data';
import { trackSharedGoal, useSavingItems } from '../saving';
import { speakMasked } from '../../../shared/masked-text';
import { SavingQuestionError } from '../saving-parts';
import { toDraft } from '../split-editor';
import { useBackOr } from '../../../shared/back-or';
import { backScreen } from '../../frame';

type Field = 'amount' | 'deadline' | 'name' | 'monthly' | 'memo';
type Patch = Partial<Pick<Goal, 'name' | 'target_amount' | 'deadline' | 'memo'>>;
class ConflictFound extends Error {
  constructor(readonly current: Goal) {
    super('conflict');
  }
}

// W-10a 저금 항목 고치기(20): 목표 금액 Q3(+ ‘목표 금액 지우기’), 기한 Q4(+ ‘기한 지우기’, 이번 달 이전 안 됨), 이름 Q5.
// 저장 = 바로 반영 + Toast ‘되돌리기’. 우리 둘 항목(합쳐서)은 상대 알림·활동 기록(서버).
// 목표 금액을 처음 정할 때(`?first=1`)는 저장 뒤 기한으로 이어짐. 매달 금액은 W-01에서.
// 매달 금액(2026-11-09 round 3, W-10 ‘바꾸기’): 그 항목이 있는 월급 계획의 이 줄만 바꿔 save_split(W-01 저장과 같음) + 되돌리기.
// 새 목표 금액(`?retarget=1`, W-12a ‘목표 금액을 새로 정할게요’): 달성 항목, 모은 금액보다 커야 함 → saving_item_retarget → 기한으로.
// 합쳐서 모드에서 파트너가 1분 안에 같은 칸을 바꿨으면 충돌 선택(ConflictChoice, 30 동기화 2장). 비교 기준은 이 화면을 열 때 값
export function W10aSavingEdit() {
  const { id = '', field = 'amount' } = useParams();
  const [params] = useSearchParams();
  const first = params.get('first') === '1';
  const wantRetarget = params.get('retarget') === '1';
  const me = useMe();
  const partnerQ = usePartner();
  const splits = useSplits();
  const { masked } = useMask();
  const [monthly, setMonthly] = useState<number | null | undefined>(undefined);
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면 그 저금 상세로(shared/back-or.ts)
  const goBack = useBackOr(savingPaths.item(id));
  const { state } = useLocation();
  const qc = useQueryClient();
  const d = useSavingItems();
  const live = d.ready ? d.byId(id)?.goal : undefined;
  // 열 때 값(충돌 비교 기준). 같은 화면에서 칸이 바뀌면(목표 금액 → 기한) 다시 잡음
  const [opened, setOpened] = useState<{ field: string; goal: Goal } | null>(null);
  const [amount, setAmount] = useState<number | null | undefined>(undefined);
  const [ym, setYm] = useState<YearMonth | null | undefined>(undefined);
  const [name, setName] = useState<string | undefined>(undefined);
  const [memo, setMemo] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const leaveAsk = useLeaveConfirm();
  // 충돌 선택(30 동기화 2장): ‘내 값’을 고르면 처음 보내려던 Toast 문장 그대로(2026-11-12 S7-11)
  const [conflict, setConflict] = useState<{ patch: Patch; current: Goal; text: string } | null>(
    null,
  );
  useEffect(() => {
    if (live && opened?.field !== field) setOpened({ field, goal: live });
  }, [live, opened, field]);
  const back = () => nav(savingPaths.item(id), backScreen(true, state));
  // 못 불러오면 오류 + 다시 시도(13 공통 상태 7번, 2026-11-12 S7-04)
  if (!d.ready && d.failed) return <SavingQuestionError onBack={goBack} onRetry={d.retry} />;
  if (!d.ready) return <QuestionSkeleton />;
  const g = (opened?.field === field ? opened.goal : undefined) ?? live;
  const f = field as Field;
  const item = d.byId(id);
  if (!g || !item || !['amount', 'deadline', 'name', 'monthly', 'memo'].includes(f))
    return <Navigate to={salaryPaths.checklist} replace />;
  if (!item.canEdit || item.state === 'closed')
    return <Navigate to={savingPaths.item(id)} replace />;
  // 기한은 목표 금액이 있을 때만
  if (f === 'deadline' && g.target_amount === null)
    return <Navigate to={savingPaths.edit(id, 'amount')} state={state} replace />;

  // 새 목표 금액: 달성했고 아직 고르지 않은 항목만(아니면 보통 목표 금액 고치기)
  const retarget = f === 'amount' && wantRetarget && item.state === 'achieved';
  const curAmount = amount === undefined ? (retarget ? null : g.target_amount) : amount;
  const low = retarget && curAmount !== null && curAmount <= item.saved;
  // 매달 금액: 공동 월급 계획의 이 줄만 바꾼 초안(2026-11-30 늘 공동)
  const split = (splits.data ?? []).find((x) => x.owner_user_id === null);
  const stored: SplitLineDraft[] | null = split ? toDraft(split.split_line) : null;
  const curMonthly = monthly === undefined ? item.monthly : monthly;
  const nextLines = (v: number): SplitLineDraft[] => {
    const base = stored ?? [];
    return base.some((l) => l.kind === 'saving' && l.goalId === g.id)
      ? base.map((l) => (l.kind === 'saving' && l.goalId === g.id ? { ...l, amount: v } : l))
      : [...base, { kind: 'saving', goalId: g.id, amount: v }];
  };
  const income = (me.data?.monthly_income ?? 0) + (partnerQ.data?.monthly_income ?? 0);
  // 매달 금액을 늘려 월급을 넘으면 ‘저장’을 막음(06 3-3, 2026-11-26 사용자 결정). 줄이는 변경은 넘쳐 있어도 막지 않음
  const over = planInputCheck({
    left0: leftover(income, nextLines(0)),
    before: item.monthly,
    after: curMonthly,
  });
  const leftAfter = over.left;
  // 기한 처음 값: 지금 기한, 없으면 1년 뒤(W-11d와 같음, 2026-11-12 S7-07)
  const initialYm = (g.deadline?.slice(0, 7) as YearMonth | undefined) ?? defaultDeadline();
  const curYm = ym === undefined ? initialYm : ym;
  const curName = name ?? g.name;
  const curMemo = memo ?? g.memo ?? '';
  const dirty = {
    amount: curAmount !== (retarget ? null : g.target_amount),
    deadline: curYm !== initialYm,
    name: curName !== g.name,
    monthly: curMonthly !== item.monthly,
    memo: curMemo !== (g.memo ?? ''),
  }[f];
  const err =
    f === 'deadline' && curYm && curYm < thisMonth() ? copy.notBeforeThisMonth : undefined;
  const refresh = () =>
    Promise.all(
      [qk.goals, qk.splits, ['pay_checklist'], qk.goalSaved].map((k) =>
        qc.invalidateQueries({ queryKey: k }),
      ),
    );

  const trackTarget = (v: number) =>
    track('saving_item_target_set', {
      had_target: g.target_amount !== null,
      has_deadline: g.deadline !== null,
      target_band: amountBand(v),
    });
  /** 열 때 값이 그대로면 바꿈. force면 묻지 않고 덮음(‘내 값’ 고름) */
  const write = async (patch: Patch, force: boolean) => {
    if (force) return updateGoal(g.id, patch);
    const base: Patch = Object.fromEntries(Object.keys(patch).map((k) => [k, g[k as keyof Patch]]));
    const r = await updateIfUnchanged('goal', g.id, patch, base);
    if (r.ok) return;
    const dec = conflictDecision(r.current, patch, d.meId);
    if (dec === 'same') return;
    if (dec === 'choose') throw new ConflictFound(r.current as Goal);
    await updateGoal(g.id, patch);
  };
  const send = async (patch: Patch, text: string, force = false): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      await write(patch, force);
      setConflict(null);
      trackSharedGoal(d.ready ? d : null);
      // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
      toast(text);
      await refresh();
      return true;
    } catch (e) {
      if (e instanceof ConflictFound) {
        setConflict({ patch, current: e.current, text });
        return false;
      }
      // 2026-12-16: 같은 이름이 이미 있음(서버 트리거 goal_name_unique). 다시 시도해도 같으니 ‘다시 시도’ 없이 안내만
      if (e instanceof Error && e.message.includes('duplicate_name')) {
        toast(copy.duplicateName);
        return false;
      }
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void send(patch, text, force) });
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** 매달 금액 저장(save_split) + 되돌리기(바꾸기 전 월급 계획 그대로) */
  const sendMonthly = async (v: number): Promise<boolean> => {
    if (busy || !stored) return false;
    setBusy(true);
    const write = async (lines: SplitLineDraft[]) => {
      await saveSplit(lines);
      await refresh();
    };
    try {
      await write(nextLines(v));
      track('saving_monthly_changed', {
        monthly_band: amountBand(v),
        direction: v > item.monthly ? 'up' : 'down',
      });
      toast(copy.monthlyChanged);
      return true;
    } catch {
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void sendMonthly(v) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** 새 목표 금액 저장 + 되돌리기(예전 목표 금액·기한, 달성) → 기한으로 */
  const sendRetarget = async (v: number): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      await retargetSavingItem(g.id, v);
      track('saving_item_after_achieve', { choice: 'retarget' });
      trackSharedGoal(d.ready ? d : null);
      toast(copy.amountChanged);
      await refresh();
      return true;
    } catch (e) {
      toast(e instanceof SavingTargetTooLow ? copy.retargetLow : copy.saveFailed);
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };
  const after = (ok: boolean) => {
    if (!ok) return;
    // 새 목표 금액은 기한을 지웠으니 기한으로 이어짐(처음 정할 때와 같음)
    // ?first=1을 넘겨 기한 화면에 ‘기한 없이 모을게요’(W-11d와 같음, 2026-11-12 S7-07)
    if (retarget) return nav(`${savingPaths.edit(id, 'deadline')}?first=1`, { replace: true, state });
    // 목표 금액을 처음 정했으면 기한으로 이어짐(20 W-10a)
    if (f === 'amount' && first)
      nav(`${savingPaths.edit(id, 'deadline')}?first=1`, { replace: true, state });
    else back();
  };

  const changed =
    f === 'memo'
      ? curMemo.trim() !== (g.memo ?? '')
      : f === 'monthly'
      ? curMonthly !== null && curMonthly !== item.monthly
      : f === 'amount'
        ? curAmount !== null && curAmount !== g.target_amount
        : f === 'deadline'
          ? !!curYm && ymToDate(curYm) !== g.deadline?.slice(0, 10)
          : !!curName.trim() && curName.trim() !== g.name;
  const submit = async () => {
    if (f === 'monthly') {
      if (!changed || curMonthly === null) return back();
      if (await sendMonthly(curMonthly)) back();
      return;
    }
    if (retarget) {
      if (curAmount === null || low) return;
      return after(await sendRetarget(curAmount));
    }
    if (!changed || err) return after(true);
    if (f === 'memo')
      return after(await send({ memo: curMemo.trim() || null }, copy.memoChanged));
    if (f === 'amount') {
      const ok = await send({ target_amount: curAmount }, copy.amountChanged);
      // 저장이 된 뒤에만(2026-11-12 S7-16)
      if (ok) trackTarget(curAmount ?? 0);
      return after(ok);
    }
    if (f === 'deadline')
      return after(await send({ deadline: ymToDate(curYm as YearMonth) }, copy.deadlineChanged));
    return after(await send({ name: curName.trim() }, copy.nameChanged));
  };
  const title = retarget
    ? copy.retargetQ
    : f === 'monthly'
      ? copy.addMonthlyQ
      : f === 'amount'
        ? copy.addTargetQ
        : f === 'deadline'
          ? copy.addDeadlineQ
          : f === 'memo'
            ? copy.memoQ
            : copy.addNameQ;
  // 기한: W-11d와 같은 보조 줄 “기한까지 매달 n이면 돼요. 지금은 m씩 모아요” + 늦어지면 “지금대로면 기한보다 n개월 늦어요”(2026-11-12 S7-07)
  const plan = { target: g.target_amount, saved: item.saved, deadline: curYm };
  const need = f === 'deadline' && curYm ? savingNeed(plan) : null;
  const late = f === 'deadline' && curYm ? savingLate(plan, item.monthly) : null;
  const eta = late !== null ? savingEta(plan, item.monthly) : null;
  const help = retarget ? (
    copy.retargetHelp(money(item.saved, masked))
  ) : f === 'monthly' ? (
    leftAfter >= 0 ? (
      speakMasked(copy.leftover(money(leftAfter, masked)))
    ) : (
      <>
        {copy.overIncome[0]}
        <span className="hg-over">{speakMasked(money(-leftAfter, masked))}</span>
        {copy.overIncome[1]}
      </>
    )
  ) : need !== null ? (
    <>
      {copy.needPerMonth(
        money(need, masked),
        item.monthly ? money(item.monthly, masked) : undefined,
      )}
      {late !== null && eta && (
        <>
          <br />
          {copy.etaAt(formatYm(eta))}
        </>
      )}
    </>
  ) : undefined;
  const show = (x: Goal) =>
    f === 'amount'
      ? x.target_amount === null
        ? '-'
        : formatWon(x.target_amount)
      : f === 'deadline'
        ? x.deadline
          ? formatYm(x.deadline)
          : '-'
        : x.name;
  const partner = d.partnerName;
  const current =
    f === 'amount'
      ? { target_amount: curAmount }
      : f === 'deadline' && curYm
        ? { deadline: ymToDate(curYm) }
        : { name: curName.trim() };
  return (
    <QuestionLayout
      title={title}
      help={help}
      onBack={() => leaveAsk.tryLeave(dirty, back)}
      primary={{
        label: copy.saveEdit,
        disabled:
          !!err ||
          low ||
          (f === 'monthly' &&
            (curMonthly === null || curMonthly % 10_000 !== 0 || !stored || over.blocked)) ||
          (f === 'amount' && !curAmount) ||
          (f === 'deadline' && !curYm) ||
          (f === 'name' && !curName.trim()),
        loading: busy,
      }}
      onSubmit={() => void submit()}
      // 목표 금액을 처음(또는 새로) 정한 뒤 이어진 기한: ‘기한 없이 모을게요’ = 기한 없이 W-10으로(S7-07)
      later={
        f === 'deadline' && first && g.deadline === null
          ? { label: copy.addNoDeadline, onClick: back }
          : undefined
      }
    >
      {f === 'amount' && (
        <AmountInput label={title} value={curAmount} onChange={(v) => setAmount(v)} />
      )}
      {low && (
        <p className="hg-help is-error" role="alert">
          {copy.retargetLow}
        </p>
      )}
      {f === 'monthly' && (
        <AmountInput
          label={title}
          value={curMonthly}
          onChange={(v) => setMonthly(v)}
          // 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가
          // 2026-12-03 ‘공통 인풋 규칙’: 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내
          error={
            curMonthly !== null && curMonthly % 10_000 !== 0 ? copy.tenThousandUnit : undefined
          }
        />
      )}
      {f === 'monthly' && leftAfter < 0 && (
        // 월급을 넘으면 회색 글자 버튼 ‘월급 고치기’ → W-01 월급 금액 시트(3b)
        <button
          type="button"
          className="hg-btn hg-btn--link"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => nav(`${salaryPaths.plan}?income=1`)}
        >
          {copy.fixIncome}
        </button>
      )}
      {f === 'amount' && !retarget && g.target_amount !== null && (
        // 목표 금액을 지우면 기한도 같이 지움(20 W-10a 2번). 회색 글자 버튼(2026-11-12 S7-12)
        <button
          type="button"
          className="hg-btn hg-btn--link"
          style={{ alignSelf: 'flex-start' }}
          onClick={() =>
            void send({ target_amount: null, deadline: null }, copy.targetCleared).then(after)
          }
        >
          {copy.clearTarget}
        </button>
      )}
      {f === 'deadline' && (
        <YearMonthField
          label={title}
          value={curYm}
          onChange={(v) => setYm((v as YearMonth | null) ?? null)}
          error={err}
        />
      )}
      {f === 'deadline' && g.deadline !== null && (
        <button
          type="button"
          className="hg-btn hg-btn--link"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => void send({ deadline: null }, copy.deadlineCleared).then(after)}
        >
          {copy.clearDeadline}
        </button>
      )}
      {f === 'name' && (
        <ShortText
          label={title}
          value={curName}
          onChange={setName}
          max={20}
          error={curName.trim() ? undefined : copy.nameRequired}
        />
      )}
      {/* 2026-12-03 사용자 결정: 저축·투자에도 메모 한 줄(비우고 저장하면 지움) */}
      {f === 'memo' && (
        <ShortText
          label={title}
          value={curMemo}
          onChange={setMemo}
          max={MEMO_MAX}
          placeholder={copy.memoPlaceholder}
        />
      )}
      {conflict && (
        <ConflictChoice
          title={copy.conflictQ}
          body={copy.conflictBody(partner)}
          mine={{ label: copy.conflictMine, value: show({ ...g, ...current }) }}
          theirs={{ label: copy.conflictTheirs(partner), value: show(conflict.current) }}
          busy={busy}
          onMine={() => void send(conflict.patch, conflict.text, true).then(after)}
          onTheirs={() => {
            setConflict(null);
            void refresh().then(back);
          }}
        />
      )}
      {leaveAsk.modal}
    </QuestionLayout>
  );
}
