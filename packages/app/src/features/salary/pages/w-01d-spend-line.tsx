import { deleteSplitLine, qk, setLineOwner, setSplitLine } from '@sweetwo/api';
import {
  leftover,
  lineOwnerSide,
  ownerChangeable,
  planInputCheck,
  quickChips,
  type LineOwnerSide,
} from '@sweetwo/core';
import { FormAmount, FormFold, FormFolds, FormSection, PageHeader } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { carryToast, toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { useMe, usePartner, useSplits } from '../data';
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
  const nav = useNavigate();
  const qc = useQueryClient();
  const splits = useSplits();
  const me = useMe();
  const partner = usePartner();
  const { masked } = useMask();
  const [fold, setFold] = useState<'name' | 'memo' | null>(null);
  // 2026-12-07 사용자 결정: 줄 금액 0원 불가. 0원을 넣으면 저장하지 않고 칸 아래로 안내 한 줄
  const [zeroAmount, setZeroAmount] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(줄은 되살릴 수 없음)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody });
  const back = useBackOr(salaryPaths.plan);
  if (!splits.data || !me.data) return <LoadingFrame current="salary" sub="detail" />;
  const split = splits.data.find((s) => s.split_line.some((l) => l.id === id));
  const line = split?.split_line.find((l) => l.id === id);
  if (!line) return <Navigate to={salaryPaths.plan} replace />;
  const m = (v: number) => money(v, masked);
  const income = (me.data.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  const lines = splits.data.flatMap((s) => (s.id === split?.id ? s.split_line : []));
  const left0 = leftover(
    income,
    lines.map((l) => ({ kind: l.kind, amount: l.id === id ? 0 : l.amount, goalId: l.goal_id })),
  );
  const refresh = () =>
    Promise.all(
      [qk.splits, ['pay_checklist']].map((k) => qc.invalidateQueries({ queryKey: k })),
    );
  const save = async (patch: Parameters<typeof setSplitLine>[1], text: string) => {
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
  const owner = partner.data
    ? { value: lineOwnerSide(line.user_id, me.data.id), partnerName: partner.data.nickname ?? '', myName: me.data.nickname ?? '' }
    : null;
  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        title={line.name ?? ''}
        backLabel={copy.back}
        backTo={copy.planTitle}
        onBack={back}
      />
      <div className="hg-page">
        <div className="hg-form hg-form--inline">
          <FormSection title={copy.formMonthlyQ}>
            <FormAmount
              label={copy.formMonthlyQ}
              sheetTitle={copy.formMonthlyKeypad}
              closeLabel={copy.close}
              confirmLabel={copy.ok}
              value={line.amount}
              onChange={(v) => saveAmount(v ?? 0)}
              quick={quickChips.spend}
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
                  void (async () => {
                    try {
                      await setLineOwner(id, v === 'together' ? null : v === 'me' ? (me.data?.id ?? null) : (partner.data?.id ?? null));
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
          onClick={() =>
            removeAsk.ask(
              line.name ?? '',
              () =>
                void deleteSplitLine(id)
                  .then(refresh)
                  .then(() => {
                    carryToast(copy.lineDeleted(line.name ?? ''));
                    // carryToast는 화면 하나까지만 따라가므로 /current(한 번 더 넘김) 대신 그 템플릿으로 바로
                    nav(split ? salaryPaths.planOf(split.id) : salaryPaths.plan, { replace: true });
                  })
                  .catch(() => toast(copy.saveFailed)),
            )
          }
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
          chips={[]}
          onClose={() => setFold(null)}
          onPickChip={() => setFold(null)}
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
