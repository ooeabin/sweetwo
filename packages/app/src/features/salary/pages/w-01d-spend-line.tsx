import { deleteSplitLine, qk, setLineOwner, setSplitLine } from '@sweetwo/api';
import {
  leftover,
  lineOwnerSide,
  lineShares,
  ownerChangeable,
  planInputCheck,
  quickChips,
  sharesToSave,
  type LineOwnerSide,
} from '@sweetwo/core';
import { FormAmount, FormFold, FormFolds, FormSection, PageHeader } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useRemoveConfirm } from '../../../shared/confirm';
import { usePlanDraft } from '../plan-draft';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy, spendLineArt } from '../copy';
import { PersonDot } from '../../../shared/person';
import { NameWithArt } from '../name-art';
import { useMe, usePartner, useSpace, useSplits } from '../data';
import { NameSheet } from '../name-sheet';
import { MemoSheet, OwnerChoice } from '../receipt-parts';
import { salaryPaths } from '../paths';

/**
 * W-01d 지출 줄 상세(2026-12-04 사용자 결정 “지출에서 세부 항목 눌렀을 때 보이는 바텀시트가 저축·투자 세부 항목 눌렀을 때랑 다름, 통일해 줘”):
 * 저축·투자 상세(W-10)와 같은 틀 — 매달 금액은 화면에서 바로 고치는 칸, 이름·메모·누구 몫은 접힌 줄, 맨 아래 ‘항목 지우기’.
 * 줄 금액 시트는 두 종류 모두 ‘금액 + 상세 보기’ 하나로 같아진다.
 */
export function W01dSpendLine() {
  const { id = '' } = useParams();
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts).
  // 바로 열렸을 때 돌아갈 곳은 템플릿 목록(어느 템플릿인지는 아직 모름)
  const exit = useFlowExit(salaryPaths.plan);
  const qc = useQueryClient();
  const splits = useSplits();
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const { masked } = useMask();
  const [fold, setFold] = useState<'name' | 'memo' | null>(null);
  // 2026-12-07 사용자 결정: 줄 금액 0원 불가. 0원을 넣으면 저장하지 않고 칸 아래로 안내 한 줄
  const [zeroAmount, setZeroAmount] = useState(false);
  // ‘같이’ 줄 두 칸(2026-12-07 ADR 0013): 두 onChange(좁은 창 시트는 둘을 잇달아 커밋)를 한 번의 저장으로 모음
  const pending = useRef<{ mine: number; partner: number } | null>(null);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(줄은 되살릴 수 없음)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody });
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 고치던 템플릿의 초안이 열려 있으면 여기서 고친 것도
  // 바로 저장하지 않고 초안에 담는다(저장은 W-01 머리 ‘저장하기’ 한 번)
  const plan = usePlanDraft();
  const back = useBackOr(salaryPaths.plan);
  if (!splits.data || !me.data || !space.data)
    return <LoadingFrame current="salary" sub="detail" />;
  // 2026-12-16 사용자 결정 “상세보기로 통일”: 아직 저장하지 않은 줄(초안에만 있는 줄)도 이 화면으로 온다.
  // 그 줄은 서버에 없으므로 고치던 템플릿에서 초안 key로 찾는다
  const split =
    splits.data.find((s) => s.split_line.some((l) => l.id === id)) ??
    splits.data.find((s) => s.id === plan.splitId);
  const serverLine = split?.split_line.find((l) => l.id === id);
  // 초안이 이 템플릿 것이면 화면도 초안 값으로 그린다(서버 값은 아직 예전 그대로다)
  const dl =
    plan.splitId && plan.splitId === split?.id ? plan.lines.find((d) => d.key === id) : undefined;
  const onDraft = !!dl;
  const line = serverLine
    ? dl
      ? {
          ...serverLine,
          amount: dl.amount,
          name: dl.name ?? serverLine.name,
          memo: dl.memo ?? null,
          starter_amount: dl.starter ?? null,
          user_id: dl.userId ?? null,
          category: dl.category ?? null,
        }
      : serverLine
    : dl && split
      ? // 저장해야 생기는 새 줄: 초안 값만으로 그린다(저축·투자면 이름은 만들려는 항목 이름)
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
          in_checklist: true,
          auto_pay: false,
          auto_day: null,
        }
      : undefined;
  if (!line) return <Navigate to={salaryPaths.plan} replace />;
  const m = (v: number) => money(v, masked);
  const income = (me.data.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  const lines = splits.data.flatMap((s) => (s.id === split?.id ? s.split_line : []));
  const left0 = leftover(
    income,
    lines.map((l) => ({ kind: l.kind, amount: l.id === id ? 0 : l.amount, goalId: l.goal_id })),
  );
  const refresh = () =>
    Promise.all([qk.splits, ['pay_checklist']].map((k) => qc.invalidateQueries({ queryKey: k })));
  const save = async (patch: Parameters<typeof setSplitLine>[1], text: string) => {
    // 초안이면 서버로 가지 않는다(저장은 W-01 ‘저장하기’). 화면은 초안 값으로 바로 바뀌어 결과가 보이므로 Toast도 없다
    if (onDraft) {
      plan.set(id, {
        ...(patch.amount !== undefined ? { amount: patch.amount } : {}),
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.memo !== undefined ? { memo: patch.memo || null } : {}),
        ...(patch.starter !== undefined ? { starter: patch.starter } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
      });
      return;
    }
    try {
      await setSplitLine(id, patch);
      await refresh();
      toast(text);
    } catch {
      toast(copy.saveFailed);
    }
  };
  const saveAmount = (v: number) => {
    // 2026-12-07 사용자 결정: 줄 금액 0원은 저장하지 않고 안내만(칸 아래 “0원보다 큰 금액을 넣어 주세요”)
    setZeroAmount(v <= 0);
    if (v <= 0 || v === line.amount) return;
    // 늘려서 월급을 넘으면 저장하지 않음(06 3-3, core planInputCheck)
    if (planInputCheck({ left0, before: line.amount, after: v }).blocked) return;
    void save({ amount: v }, copy.lineChanged(line.name ?? '', m(v)));
  };
  // ‘같이’ 줄(연결)이면 내 몫·상대 몫 두 칸(2026-12-07 ADR 0013)
  const meId = me.data.id;
  const connected = space.data.couple_state === 'connected' && !!partner.data;
  const starterId = space.data.created_by;
  const myName = me.data.nickname || copy.ownerMeFallback;
  const partnerName = partner.data?.nickname || copy.partnerFallback;
  const sh = connected && line.user_id == null ? lineShares(line, { me: meId, starterId }) : null;
  // 두 칸 저장: 어느 칸이 바뀌든 둘을 합쳐 총액·시작한 사람 몫으로 한 번 저장(좁은 창 시트의 잇단 커밋을 마이크로태스크로 모음).
  // 총액이 1만 원 단위가 아니면 저장하지 않음(각 칸은 1만 원 단위가 아니어도 됨)
  const saveShares = (patch: { mine?: number; partner?: number }) => {
    const base = pending.current ?? { mine: sh?.mine ?? 0, partner: sh?.partner ?? 0 };
    pending.current = { ...base, ...patch };
    queueMicrotask(() => {
      const p = pending.current;
      if (!p) return;
      pending.current = null;
      const total = p.mine + p.partner;
      setZeroAmount(total <= 0);
      if (total <= 0 || total % 10_000 !== 0) return;
      const saveVals = sharesToSave({ mine: p.mine, partner: p.partner }, { me: meId, starterId });
      const curStarter = line.starter_amount ?? Math.floor(line.amount / 2);
      if (saveVals.amount === line.amount && saveVals.starter === curStarter) return;
      if (planInputCheck({ left0, before: line.amount, after: total }).blocked) return;
      void save(saveVals, copy.lineChanged(line.name ?? '', m(total)));
    });
  };
  const owner = partner.data
    ? {
        value: lineOwnerSide(line.user_id, me.data.id),
        partnerName: partner.data.nickname ?? '',
        myName: me.data.nickname ?? '',
      }
    : null;
  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        // 2026-12-16 사용자 결정 “추가 상세 화면에서도 항목 이름 앞에 이모지”: W-01 줄과 같은 칩 그림
        title={<NameWithArt name={line.name ?? ''} art={spendLineArt(line.name ?? '')} />}
        backLabel={copy.back}
        backTo={copy.planTitle}
        onBack={back}
      />
      <div className="hg-page">
        <div className="hg-form hg-form--inline">
          <FormSection title={copy.formMonthlyQ}>
            <FormAmount
              label={sh ? myName : copy.formMonthlyQ}
              // 2026-12-16 사용자 결정 “이름 나오는 곳에도 동일하게”: ‘같이’ 줄 두 칸 이름 앞 사람 사진
              labelArt={
                sh ? (
                  <PersonDot name={myName} starter={starterId === meId} userId={meId} size="sm" />
                ) : undefined
              }
              showLabel={!!sh}
              sheetTitle={copy.formMonthlyKeypad}
              closeLabel={copy.close}
              confirmLabel={copy.ok}
              value={sh ? sh.mine : line.amount}
              onChange={sh ? (v) => saveShares({ mine: v ?? 0 }) : (v) => saveAmount(v ?? 0)}
              second={
                sh
                  ? {
                      label: partnerName,
                      labelArt: (
                        <PersonDot
                          name={partnerName}
                          starter={starterId !== meId}
                          userId={partner.data?.id}
                          size="sm"
                        />
                      ),
                      value: sh.partner,
                      onChange: (v) => saveShares({ partner: v ?? 0 }),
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
          <FormFolds>
            <FormFold
              label={copy.newLineName}
              value={line.name ?? undefined}
              placeholder={copy.foldWrite}
              onClick={() => setFold('name')}
            />
            <FormFold
              label={copy.foldMemo}
              value={line.memo || undefined}
              placeholder={copy.foldWrite}
              onClick={() => setFold('memo')}
            />
          </FormFolds>
          {owner && ownerChangeable({ kind: line.kind, user_id: line.user_id }, me.data.id) && (
            <FormSection title={copy.ownerQ}>
              <OwnerChoice
                value={owner.value}
                onChange={(v: LineOwnerSide) => {
                  const to =
                    v === 'together'
                      ? null
                      : v === 'me'
                        ? (me.data?.id ?? null)
                        : (partner.data?.id ?? null);
                  // 초안이면 누구 몫도 초안에(2026-12-16)
                  if (onDraft) return plan.set(id, { userId: to });
                  void (async () => {
                    try {
                      await setLineOwner(id, to);
                      await refresh();
                    } catch {
                      toast(copy.saveFailed);
                    }
                  })();
                }}
                partnerName={owner.partnerName}
                myName={owner.myName}
                title={false}
              />
            </FormSection>
          )}
        </div>
        {/* 2026-12-04: 위험한 동작이라 화면 맨 아래(저축·투자 상세와 같음) */}
        <button
          type="button"
          className="hg-btn hg-btn--link hg-btn--danger-text"
          style={{ alignSelf: 'center', marginTop: 'var(--space-4)' }}
          aria-label={copy.removeLineLabel(line.name ?? '')}
          onClick={() => {
            // 2026-12-16: 초안이면 확인창 없이 초안에서만 뺀다 — 아직 지워지는 게 아니라서(저장할 때 지워진다)
            // 되돌릴 수 있고, 저장하지 않고 화면을 떠나면 그때 확인창이 받쳐 준다(확인창 기준 ②)
            if (onDraft) {
              plan.remove(id);
              return exit();
            }
            removeAsk.ask(
              line.name ?? '',
              () =>
                void deleteSplitLine(id)
                  .then(() => {
                    toast(copy.lineDeleted(line.name ?? ''));
                    // /current(한 번 더 넘김) 대신 그 템플릿으로 바로(화면 깜빡임을 줄인다)
                    exit();
                    return refresh();
                  })
                  .catch(() => toast(copy.saveFailed)),
            );
          }}
        >
          {copy.removeLine}
        </button>
        {removeAsk.modal}
      </div>
      {fold === 'name' && (
        <NameSheet
          title={copy.newLineName}
          placeholder={copy.nameExampleSpend}
          initial={line.name ?? ''}
          onClose={() => setFold(null)}
          onConfirm={(v) => {
            setFold(null);
            void save({ name: v }, copy.nameChanged);
          }}
        />
      )}
      {fold === 'memo' && (
        <MemoSheet
          value={line.memo ?? ''}
          onClose={() => setFold(null)}
          onDone={(v) => {
            setFold(null);
            void save({ memo: v || null }, copy.saved);
          }}
        />
      )}
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
