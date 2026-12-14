import {
  distributeMoneyIn,
  fetchMoneyIns,
  logMoneyIn,
  MoneyInBlocked,
  qk,
  updateMoneyIn,
  type MoneyInKind,
} from '@sweetwo/api';
import { amountBand, incomeArtKey, todayKst } from '@sweetwo/core';
import {
  AmountInput,
  Chip,
  DateField,
  Illustration,
  QuestionLayout,
  QuestionSkeleton,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { MoneyField } from '../money-field';
import { copy } from '../copy';
import { useMe } from '../data';
import { salaryPaths, togetherPaths } from '../paths';
import { useSavingItems } from '../saving';
import { SavingQuestionError } from '../saving-parts';
import { refreshMoneyIn } from '../together';

type MoneyInChip = (typeof copy.moneyInChips)[number];

/** 끝나고 돌아갈 곳(`?back=`, 앱 안 주소만). 없으면 월급 탭 */
const backOf = (p: URLSearchParams) => {
  const b = p.get('back');
  return b && b.startsWith('/') && !b.startsWith('//') ? b : salaryPaths.checklist;
};

/**
 * W-20 수입 입력하기(20 v2.2, 모든 사람, N8·F1): “얼마를 받았어요?” 금액 + 받은 날(오늘, 미래 불가) + 칩(미리 고른 값 없음,
 * 날짜 없는 사람은 ‘프리랜스’ ‘부업’ 맨 앞, 2026-11-29 예전 ‘프리랜스·부업’ 한 칩을 둘로, 둘 다 work). ‘다음’ = log_money_in → W-20a. H-10, H-11/H-13, W-10, W-13 “+ 수입 입력하기”에서 열림.
 * `?edit={기록}`(W-20b ‘고치기’, 2026-11-14 M6)이면 그 기록 값으로 채우고 ‘저장’ = money_in_set → 들어온 화면으로
 */
export function W20MoneyIn() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const me = useMe();
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<string | null>(todayKst());
  const [chip, setChip] = useState<MoneyInChip['key'] | null>(null);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  // 받은 날은 처음엔 “오늘” 한 줄, ‘바꾸기’를 누르면 날짜 칸(날짜 칸이 처음부터 있으면 금액 칸 포커스를 가져감)
  const editId = params.get('edit');
  const ins = useQuery({
    queryKey: qk.moneyIns,
    queryFn: () => fetchMoneyIns(),
    enabled: !!editId,
  });
  const rec = editId ? ins.data?.find((r) => r.id === editId) : undefined;
  // 고치기: 처음 한 번 기록 값으로 채움
  useEffect(() => {
    if (!rec) return;
    setAmount(rec.amount);
    // 어느 칩이었는지는 저장하지 않아 work는 첫 칩(‘프리랜스’)
    setChip(copy.moneyInChips.find((c) => c.kind === rec.kind)?.key ?? null);
    setDate(rec.received_on);
  }, [rec?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = useBackOr(editId ? togetherPaths.moneyInList : backOf(params));
  if (me.isLoading || (editId && ins.isLoading)) return <QuestionSkeleton title={copy.moneyInQ} />;
  if (editId && !rec) return <Navigate to={togetherPaths.moneyInList} replace />;
  const none = !!me.data?.payday_none;
  const chips: readonly MoneyInChip[] = none
    ? [
        ...copy.moneyInChips.filter((c) => c.kind === 'work'),
        ...copy.moneyInChips.filter((c) => c.kind !== 'work'),
      ]
    : copy.moneyInChips;
  const kind: MoneyInKind | null = copy.moneyInChips.find((c) => c.key === chip)?.kind ?? null;
  const dirty = rec
    ? amount !== rec.amount || date !== rec.received_on || kind !== rec.kind
    : amount !== null || chip !== null || date !== todayKst();
  const future = date !== null && date > todayKst();
  const save = async () => {
    if (busy || !amount || !kind || !date || future) return;
    setBusy(true);
    try {
      if (rec) {
        await updateMoneyIn(rec.id, { amount, receivedOn: date, kind });
        track('money_in_edited', { distributed: false });
        await refreshMoneyIn(qc);
        toast(copy.moneyInEdited);
        close();
        return;
      }
      const id = await logMoneyIn({ amount, receivedOn: date, kind });
      track('money_in_logged', {
        kind,
        amount_band: amountBand(amount),
        saving_count: 0,
        payday_none: none,
      });
      await refreshMoneyIn(qc);
      // back이 없으면(홈 H-10·H-13, W-02 기간 줄) W-20a 다음 들어온 화면으로(W-20 자리를 W-20a가 바꿔 씀)
      const b = params.get('back');
      nav(
        `${togetherPaths.distribute(id)}${b ? `?back=${encodeURIComponent(backOf(params))}` : ''}`,
        {
          replace: true,
        },
      );
    } catch (e) {
      toast(
        e instanceof MoneyInBlocked && e.reason === 'future_date'
          ? copy.moneyInFuture
          : e instanceof MoneyInBlocked && e.reason === 'bad_amount' && rec
            ? copy.moneyInEditBelow
            : copy.failed,
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <QuestionLayout
      title={copy.moneyInQ}
      onBack={() => leaveAsk.tryLeave(dirty, close)}
      primary={{
        label: rec ? copy.moneyInEditSave : copy.next,
        disabled: !amount || !kind || !date || future,
        loading: busy,
      }}
      onSubmit={() => void save()}
    >
      <AmountInput label={copy.moneyInQ} value={amount} onChange={setAmount} embedded autoFocus />
      <div
        className="hg-row"
        role="group"
        aria-label={copy.moneyInKindLabel}
        style={{ gap: 'var(--space-2)', flexWrap: 'wrap' }}
      >
        {chips.map((c) => {
          // 칩 안 20px 그림(2026-12-14, core `INCOME_ART`, W-01e 지출 칩과 같은 hg-chip__art 자리). 파일이 없으면 이름만
          const art = incomeArtKey(c.key);
          return (
            <Chip key={c.key} selected={chip === c.key} onClick={() => setChip(c.key)}>
              {art && <Illustration name={art} className="hg-chip__art" />}
              {c.name}
            </Chip>
          );
        })}
      </div>
      <div className="hg-dfield__named">
        <span className="hg-dfield__name">{copy.moneyInDate}</span>
        <DateField
          label={copy.moneyInDate}
          value={date}
          today={todayKst()}
          maxYear={Number(todayKst().slice(0, 4)) + 1}
          max={todayKst()}
          invalid={future}
          onChange={(v) => setDate(v)}
          below={
            future ? (
              <p className="hg-help is-error" role="alert">
                {copy.moneyInFuture}
              </p>
            ) : undefined
          }
        />
      </div>
      {/* 잘못 입력한 기록 고치기·지우기(W-20b, 2026-11-14 M6) */}
      {!rec && (
        <button
          type="button"
          className="hg-btn hg-btn--link"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => leaveAsk.tryLeave(dirty, () => nav(togetherPaths.moneyInList))}
        >
          {copy.moneyInList}
        </button>
      )}
      {leaveAsk.modal}
    </QuestionLayout>
  );
}

/**
 * W-20a 저금에 나눠 넣기(20 v2.2): 내가 넣을 수 있는 저금(내 저금, 묶음의 내 줄, 같이 계열은 공동 저금) + 금액 칸(빈 칸),
 * 맨 위 “수입 300만 원 중 아직 안 넣은 100만 원”. ‘넣기’ = distribute_money_in, 합이 수입보다 크면 막음. 0원이면 기록만
 */
export function W20aDistribute() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = useSavingItems();
  const me = useMe();
  const { masked } = useMask();
  const ins = useQuery({ queryKey: qk.moneyIns, queryFn: () => fetchMoneyIns() });
  const [put, setPut] = useState<Record<string, number | null>>({});
  const [focusId, setFocusId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const leaveAsk = useLeaveConfirm();
  const back = backOf(params);
  const hasBack = !!params.get('back');
  const goBack = useBackOr(back);
  /** 끝나면 돌아갈 곳: back이 있으면 그곳, 없으면 들어온 화면(뒤로) */
  const leave = () => (hasBack ? nav(back, { replace: true }) : goBack());
  if (!d.ready && d.failed) return <SavingQuestionError onBack={goBack} onRetry={d.retry} />;
  const rec = ins.data?.find((r) => r.id === id);
  // 방금 입력한 기록이 예전 목록(W-02 ‘수입’ 묶음이 받아 둔 것)에 아직 없으면 다시 받는 동안 기다림
  if (!d.ready || ins.isLoading || (!rec && ins.isFetching))
    return <QuestionSkeleton title={copy.moneyInDistributeQ} />;
  if (!rec) return <Navigate to={back} replace />;
  const m = (v: number) => money(v, masked);
  const goals = d.live.filter((i) => i.canEdit);
  const total = Object.values(put).reduce<number>((t, v) => t + (v ?? 0), 0);
  const left = rec.amount - total;
  const over = left < 0;
  /** skip: ‘저금에 안 넣을게요’ = 기록만(2026-11-16 R4-7, 0원 ‘넣기’와 같음) */
  const finish = async (skip = false) => {
    if (busy || (over && !skip)) return;
    setBusy(true);
    try {
      const items = goals
        .filter(() => !skip)
        .filter((i) => (put[i.goal.id] ?? 0) > 0)
        .map((i) => ({ goalId: i.goal.id, amount: put[i.goal.id] ?? 0 }));
      const n = items.length ? await distributeMoneyIn(id, items) : 0;
      track('money_in_distributed', {
        kind: rec.kind,
        amount_band: amountBand(rec.amount),
        saving_count: n,
        payday_none: !!me.data?.payday_none,
        ...(skip ? { skipped: true } : {}),
      });
      await refreshMoneyIn(qc);
      toast(n && !skip ? copy.moneyInPutDone(n, m(total)) : copy.moneyInLogged);
      leave();
    } catch (e) {
      toast(e instanceof MoneyInBlocked && e.reason === 'over' ? copy.moneyInOver : copy.failed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <QuestionLayout
      title={copy.moneyInDistributeQ}
      help={
        goals.length ? copy.moneyInLeft(m(rec.amount), m(Math.max(left, 0))) : copy.moneyInNoSaving
      }
      onBack={() =>
        leaveAsk.tryLeave(
          Object.values(put).some((v) => v !== null),
          leave,
        )
      }
      primary={{ label: copy.moneyInPut, disabled: over, loading: busy }}
      onSubmit={() => void finish()}
      // 입력하기만 하고 저금에 넣지 않기(2026-11-16 R4-7). 넣을 저금이 없으면 ‘넣기’가 이미 기록만
      later={
        goals.length ? { label: copy.moneyInSkip, onClick: () => void finish(true) } : undefined
      }
    >
      <div className="hg-stack">
        {goals.map((i) => {
          const cur = put[i.goal.id] ?? 0;
          return (
            <div
              key={i.goal.id}
              className="hg-stack"
              style={{ gap: 'var(--space-1)' }}
              onFocus={() => setFocusId(i.goal.id)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                  setFocusId((f) => (f === i.goal.id ? null : f));
              }}
            >
              <MoneyField
                label={i.goal.name}
                value={put[i.goal.id] ?? null}
                placeholder="0"
                onChange={(v) => setPut((p) => ({ ...p, [i.goal.id]: v }))}
              />
              {/* 남은 돈을 이 저금에 전부(2026-11-14). 입력 중인(포커스) 칸에만, 남은 금액이 0이면 숨김(2026-11-23) */}
              {left > 0 && focusId === i.goal.id && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  className="hg-btn hg-btn--link"
                  style={{ alignSelf: 'flex-end' }}
                  aria-label={copy.moneyInAllLabel(i.goal.name)}
                  onClick={() => setPut((p) => ({ ...p, [i.goal.id]: cur + left }))}
                >
                  {copy.moneyInAll}
                </button>
              )}
            </div>
          );
        })}
        {over && (
          <p className="hg-help is-error" role="alert">
            {copy.moneyInOver}
          </p>
        )}
      </div>
      {leaveAsk.modal}
    </QuestionLayout>
  );
}
