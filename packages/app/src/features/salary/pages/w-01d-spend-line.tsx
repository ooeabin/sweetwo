import { deleteSplitLine, qk } from '@sweetwo/api';
import {
  formatDateFull,
  formatSlash,
  kstDateOf as kstDay,
  leftover,
  lineOwnerSide,
  lineShares,
  ownerChangeable,
  planInputCheck,
  quickChips,
  pickArtOf,
  sharesToSave,
  type LineOwnerSide,
} from '@sweetwo/core';
import { FormAmount, FormFold, FormFolds, FormSection, PageHeader } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm, useRemoveConfirm } from '../../../shared/confirm';
import { usePlanDraft, type DraftLine } from '../plan-draft';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy, spendLineArt, spendLineArtOf } from '../copy';
import { NameWithArt } from '../name-art';
import { useChecklists, useMe, usePartner, useSpace, useSplits } from '../data';
import { NameSheet } from '../name-sheet';
import { MemoSheet, OwnerChoice } from '../receipt-parts';
import { salaryPaths } from '../paths';

/** 이 화면에서 고친 값(‘확인’을 누르면 템플릿 초안에 담는다) */
type Edit = Partial<Pick<DraftLine, 'amount' | 'starter' | 'name' | 'memo' | 'userId' | 'art'>>;

/**
 * W-01d 지출 줄 상세(2026-12-04 사용자 결정 “지출에서 세부 항목 눌렀을 때 보이는 바텀시트가 저축·투자 세부 항목 눌렀을 때랑 다름, 통일해 줘”):
 * 저축·투자 상세(W-10)와 같은 틀 — 매달 금액은 화면에서 바로 고치는 칸, 이름·메모는 접힌 줄, 맨 아래 ‘항목 지우기’.
 * 2026-12-16 사용자 결정: 고친 것은 이 화면에 들고 있다가 머리 ‘확인’으로 템플릿 초안에 담고(서버 저장은 W-01 ‘저장하기’),
 * 고친 채 ‹를 누르면 “그만둘까요?”로 묻고 버린다.
 */
export function W01dSpendLine() {
  const { id = '' } = useParams();
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts).
  // 바로 열렸을 때 돌아갈 곳은 템플릿 목록(어느 템플릿인지는 아직 모름)
  const exit = useFlowExit(salaryPaths.plan);
  const qc = useQueryClient();
  const splits = useSplits();
  // 이번 달 확인 목록(이미 체크한 줄을 지울 때 더 세게 알리려고, 2026-12-18 사용자 결정)
  const checklists = useChecklists();
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const [fold, setFold] = useState<'name' | 'memo' | null>(null);
  const [edit, setEdit] = useState<Edit>({});
  // 2026-12-07 사용자 결정: 줄 금액 0원 불가. 0원을 넣으면 칸 아래로 안내 한 줄
  const [zeroAmount, setZeroAmount] = useState(false);
  // 월 수입을 넘거나 1만 원 단위가 아닌 금액이 칸에 있으면 ‘확인’을 막는다
  const [badAmount, setBadAmount] = useState(false);
  // ‘같이’ 줄 두 칸(2026-12-07 ADR 0013): 두 onChange(좁은 창 시트는 둘을 잇달아 커밋)를 한 번에 모음
  const pending = useRef<{ mine: number; partner: number } | null>(null);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(줄은 되살릴 수 없음)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeLineBody });
  const leaveAsk = useLeaveConfirm();
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 고친 것은 그 템플릿의 초안에 담고 저장은 W-01 머리 ‘저장하기’ 한 번
  const plan = usePlanDraft();
  const back = useBackOr(salaryPaths.plan);
  // 아직 저장하지 않은 줄(초안에만 있는 줄)도 이 화면으로 온다(2026-12-16 “상세보기로 통일”).
  // 그 줄은 서버에 없으므로 고치던 템플릿에서 초안 key로 찾는다
  const split =
    splits.data?.find((s) => s.split_line.some((l) => l.id === id)) ??
    splits.data?.find((s) => s.id === plan.splitId);
  // 이번 달에 이미 체크한 줄인지(이번 달 쓰는 템플릿일 때만, 2026-12-18 사용자 결정)
  const checkedHere =
    !!split?.is_active &&
    (checklists.data ?? [])
      .flatMap((c) => c.pay_check_line ?? [])
      .some((l) => l.split_line_id === id && l.state !== 'wait');
  // 다른 길로 바로 들어왔으면 이 줄의 템플릿 초안을 연다(‘확인’는 늘 초안에 담는다)
  useEffect(() => {
    if (split && plan.splitId !== split.id) plan.open(split.id, split.version, split.split_line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [split?.id, plan.splitId]);
  if (!splits.data || !me.data || !space.data)
    return <LoadingFrame current="salary" sub="detail" />;
  const serverLine = split?.split_line.find((l) => l.id === id);
  // 초안이 이 템플릿 것이면 화면도 초안 값으로 그린다(서버 값은 아직 예전 그대로다)
  const dl =
    plan.splitId && plan.splitId === split?.id ? plan.lines.find((d) => d.key === id) : undefined;
  const onDraft = !!dl;
  const base = serverLine
    ? dl
      ? {
          ...serverLine,
          amount: dl.amount,
          name: dl.name ?? serverLine.name,
          memo: dl.memo ?? null,
          starter_amount: dl.starter ?? null,
          user_id: dl.userId ?? null,
          category: dl.category ?? null,
          art: dl.art ?? null,
        }
      : serverLine
    : dl && split
      ? // 저장해야 생기는 새 줄: 초안 값만으로 그린다
        {
          id,
          split_id: split.id,
          space_id: space.data.id,
          kind: dl.kind,
          goal_id: dl.goalId ?? null,
          user_id: dl.userId ?? null,
          name: dl.name ?? dl.newGoal?.name ?? null,
          amount: dl.amount,
          sort: 0,
          starter_amount: dl.starter ?? null,
          memo: dl.memo ?? dl.newGoal?.memo ?? null,
          category: dl.category ?? null,
          art: dl.art ?? null,
          in_checklist: true,
          auto_pay: false,
          auto_day: null,
          created_at: null,
          created_by: null,
        }
      : undefined;
  if (!base) return <Navigate to={salaryPaths.plan} replace />;
  // 화면은 고친 값을 얹어 그린다
  const line = {
    ...base,
    amount: edit.amount ?? base.amount,
    starter_amount: edit.starter !== undefined ? edit.starter : base.starter_amount,
    name: edit.name !== undefined ? edit.name : base.name,
    memo: edit.memo !== undefined ? edit.memo : base.memo,
    user_id: edit.userId !== undefined ? edit.userId : base.user_id,
    art: edit.art !== undefined ? edit.art : base.art,
  };
  const dirty =
    line.amount !== base.amount ||
    (line.starter_amount ?? null) !== (base.starter_amount ?? null) ||
    (line.name ?? null) !== (base.name ?? null) ||
    (line.memo || null) !== (base.memo || null) ||
    (line.user_id ?? null) !== (base.user_id ?? null) ||
    (line.art ?? null) !== (base.art ?? null);
  const income = (me.data.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  const lines = splits.data.flatMap((s) => (s.id === split?.id ? s.split_line : []));
  const left0 = leftover(
    income,
    lines.map((l) => ({ kind: l.kind, amount: l.id === id ? 0 : l.amount, goalId: l.goal_id })),
  );
  const put = (patch: Edit) => setEdit((e) => ({ ...e, ...patch }));
  const setAmount = (v: number) => {
    setZeroAmount(v <= 0);
    // 늘려서 월 수입을 넘으면 담지 않음(06 3-3, core planInputCheck)
    const bad = v <= 0 || planInputCheck({ left0, before: base.amount, after: v }).blocked;
    setBadAmount(bad);
    if (!bad) put({ amount: v });
  };
  // ‘같이’ 줄(연결)이면 내 몫·상대 몫 두 칸(2026-12-07 ADR 0013)
  const meId = me.data.id;
  const connected = space.data.couple_state === 'connected' && !!partner.data;
  const starterId = space.data.created_by;
  const myName = me.data.nickname || copy.ownerMeFallback;
  const partnerName = partner.data?.nickname || copy.partnerFallback;
  const sh = connected && line.user_id == null ? lineShares(line, { me: meId, starterId }) : null;
  const soloName =
    connected && line.user_id != null ? (line.user_id === meId ? myName : partnerName) : undefined;
  // 두 칸: 어느 칸이 바뀌든 둘을 합쳐 총액·시작한 사람 몫으로 담음(좁은 창 시트의 잇단 커밋을 마이크로태스크로 모음).
  // 총액이 1만 원 단위가 아니면 담지 않음(각 칸은 1만 원 단위가 아니어도 됨)
  const setShares = (patch: { mine?: number; partner?: number }) => {
    const cur = pending.current ?? { mine: sh?.mine ?? 0, partner: sh?.partner ?? 0 };
    pending.current = { ...cur, ...patch };
    queueMicrotask(() => {
      const p = pending.current;
      if (!p) return;
      pending.current = null;
      const total = p.mine + p.partner;
      setZeroAmount(total <= 0);
      const bad =
        total <= 0 ||
        total % 10_000 !== 0 ||
        planInputCheck({ left0, before: base.amount, after: total }).blocked;
      setBadAmount(bad);
      if (bad) return;
      const v = sharesToSave({ mine: p.mine, partner: p.partner }, { me: meId, starterId });
      put({ amount: v.amount, starter: v.starter });
    });
  };
  const owner = partner.data
    ? {
        value: lineOwnerSide(line.user_id, me.data.id),
        partnerName: partner.data.nickname ?? '',
        myName: me.data.nickname ?? '',
      }
    : null;
  const commit = () => {
    if (!dirty || badAmount) return;
    plan.set(id, {
      amount: line.amount,
      starter: line.starter_amount,
      name: line.name,
      memo: line.memo || null,
      userId: line.user_id,
      art: pickArtOf('spend', line.art) ?? null,
    });
    exit();
  };
  // 만든 날·만든 사람(2026-12-16 사용자 결정, W-10과 같은 정보 묶음). 예전 줄은 몰라서 숨긴다
  const createdAt = serverLine?.created_at ?? null;
  const createdBy = serverLine?.created_by ?? null;
  const nameOf = (uid: string) => (uid === meId ? myName : partnerName);
  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        // 2026-12-16 사용자 결정 “추가 상세 화면에서도 항목 이름 앞에 이모지”: W-01 줄과 같은 칩 그림
        title={
          <NameWithArt name={base.name ?? ''} art={spendLineArtOf(base.name ?? '', base.art)} />
        }
        backLabel={copy.back}
        backTo={copy.planTitle}
        onBack={() => leaveAsk.tryLeave(dirty, back)}
        // 2026-12-16 사용자 결정: 머리 오른쪽 ‘확인’(고친 게 있을 때만). 템플릿 초안에 담기만 한다
        action={
          <button
            type="button"
            className="hg-btn hg-headaction hg-headaction--save"
            disabled={!dirty || badAmount}
            onClick={commit}
          >
            {copy.detailApply}
          </button>
        }
      />
      <div className="hg-page">
        <div className="hg-form hg-form--inline">
          <FormSection title={copy.formMonthlyQ}>
            <FormAmount
              // 2026-12-17 사용자 결정 “같이가 아닌 항목에도 누구 몫인지 이름”: 한 사람 몫이면 칸 위에 그 사람 이름
              label={sh ? myName : soloName ?? copy.formMonthlyQ}
              showLabel={!!sh || !!soloName}
              sheetTitle={copy.formMonthlyKeypad}
              closeLabel={copy.close}
              confirmLabel={copy.ok}
              value={sh ? sh.mine : line.amount}
              onChange={sh ? (v) => setShares({ mine: v ?? 0 }) : (v) => setAmount(v ?? 0)}
              second={
                sh
                  ? {
                      label: partnerName,
                      value: sh.partner,
                      onChange: (v) => setShares({ partner: v ?? 0 }),
                      allowZero: true,
                    }
                  : undefined
              }
              quick={sh ? undefined : quickChips.spend}
              allowZero={false}
              invalid={zeroAmount}
              error={zeroAmount ? copy.zeroAmount : undefined}
            />
          </FormSection>
          {/* 2026-12-16 사용자 결정: ‘누구 몫이에요?’는 ‘매달 얼마씩?’ 바로 아래 */}
          {owner && ownerChangeable({ kind: base.kind, user_id: base.user_id }, me.data.id) && (
            <FormSection title={copy.ownerQ}>
              <OwnerChoice
                value={owner.value}
                onChange={(v: LineOwnerSide) =>
                  put({
                    userId:
                      v === 'together'
                        ? null
                        : v === 'me'
                          ? (me.data?.id ?? null)
                          : (partner.data?.id ?? null),
                  })
                }
                partnerName={owner.partnerName}
                myName={owner.myName}
                title={false}
              />
            </FormSection>
          )}
          <FormFolds>
            {/* 2026-12-16 사용자 결정: 칩으로 만든 줄(묶음이 있는 줄)은 이름을 바꾸지 않는다. ‘직접 정하기’ 줄만 */}
            {!line.category && (
              <FormFold
                label={copy.newLineName}
                value={line.name ?? undefined}
                placeholder={copy.foldWrite}
                onClick={() => setFold('name')}
              />
            )}
            <FormFold
              label={copy.foldMemo}
              value={line.memo || undefined}
              placeholder={copy.foldWrite}
              onClick={() => setFold('memo')}
            />
          </FormFolds>
        </div>
        {createdAt && (
          <>
            {/* 2026-12-17 사용자 결정 “굵은 디바이더로 구분하지 말고 메모 아래 바로”: 띠 없앰(W-10과 같음) */}
            {/* 2026-12-17 사용자 결정 “만든 날 만든 사람 그냥 한 줄로 합쳐서 축약해서”(W-10과 같음) */}
            <section className="hg-page__info" aria-label={copy.info}>
              <div className="hg-fdinfo">
                <span>{createdBy ? copy.createdLabel : copy.createdOnLabel}</span>
                {createdBy ? (
                  <span>{copy.createdBy(nameOf(createdBy), formatSlash(kstDay(createdAt)))}</span>
                ) : (
                  <span>{formatDateFull(kstDay(createdAt))}</span>
                )}
              </div>
            </section>
          </>
        )}
        {/* 2026-12-04: 위험한 동작이라 화면 맨 아래(저축·투자 상세와 같음) */}
        <button
          type="button"
          className="hg-btn hg-btn--link hg-btn--danger-text"
          style={{ alignSelf: 'center', marginTop: 'var(--space-4)' }}
          aria-label={copy.removeLineLabel(base.name ?? '')}
          onClick={() => {
            // 2026-12-17 사용자 결정 “항목 지우기 했을 때 컨펌창 떠야 함”: 초안에서 빼는 것도 묻는다
            // (확인창 기준 ① 지우기는 늘 묻는다). 서버에서 실제로 지워지는 것은 W-01 ‘저장하기’ 때다
            if (onDraft) {
              return removeAsk.ask(
                base.name ?? '',
                () => {
                  plan.remove(id);
                  exit();
                },
                checkedHere ? sharedCopy.removeCheckedBody : undefined,
              );
            }
            removeAsk.ask(
              base.name ?? '',
              () =>
                void deleteSplitLine(id)
                  .then(() => {
                    toast(copy.lineDeleted(base.name ?? ''));
                    exit();
                    return qc.invalidateQueries({ queryKey: qk.splits });
                  })
                  .catch(() => toast(copy.saveFailed)),
            );
          }}
        >
          {copy.removeLine}
        </button>
        {removeAsk.modal}
        {leaveAsk.modal}
      </div>
      {fold === 'name' && (
        <NameSheet
          title={copy.newLineName}
          placeholder={copy.nameExampleSpend}
          initial={line.name ?? ''}
          // 2026-12-18 ‘직접 정하기 아이콘’: 이름을 고치는 자리에서도 아이콘을 같이 고친다(지출 세트).
          // 칩 이름 그대로면(아이콘을 안 바꿨을 때) 칩 그림을 그대로 쓴다
          artSet="spend"
          initialArt={pickArtOf('spend', line.art)}
          chipArt={spendLineArt}
          onClose={() => setFold(null)}
          onConfirm={(v, a) => {
            setFold(null);
            put(a ? { name: v, art: a } : { name: v });
          }}
        />
      )}
      {fold === 'memo' && (
        <MemoSheet
          value={line.memo ?? ''}
          onClose={() => setFold(null)}
          onDone={(v) => {
            setFold(null);
            put({ memo: v || null });
          }}
        />
      )}
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
