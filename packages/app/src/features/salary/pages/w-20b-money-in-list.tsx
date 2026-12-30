import { deleteMoneyIn, fetchMoneyIns, qk, setPaydayIncome } from '@sweetwo/api';
import { isOnline } from '@sweetwo/api';
import { amountBand, formatDateFull, formatSlashDow, todayKst } from '@sweetwo/core';
import { Button, EmptyState, ListRow, Menu, PageHeader, AddRow, SkelRows } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useRemoveConfirm } from '../../../shared/confirm';
import { track } from '../../../shared/analytics';
import { sharedCopy } from '../../../shared/copy';
import { money, useMask } from '../../../shared/mask';
import { speakMasked } from '../../../shared/masked-text';
import { PersonDot } from '../../../shared/person';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { refreshChecks, useChecklists, useMe, usePartner, useSpace } from '../data';
import { defaultIncomeLines, PaydayIncomeSheet } from '../money-in-rows';
import { savingPaths, togetherPaths } from '../paths';
import { refreshMoneyIn } from '../together';

/**
 * W-20b 수입 기록(20 v2.2 ‘고침 A’, 2026-11-14 M6): 내가 입력한 수입 입력하기 기록(최근 받은 날부터).
 * 줄 = 금액 + “11월 14일, 상여, 저금 2개에 넣었어요”. 줄 ⋯ = ‘고치기’(W-20 같은 화면, 금액·종류·받은 날) / ‘지우기’
 * (묻지 않고 지움 + Toast ‘되돌리기’ = money_in_restore). 지우면 그 기록으로 저금에 넣은 금액도 빠짐(money_in_delete).
 * 입구: W-13 ⋯ ‘수입 기록’, W-20 아래 글자 버튼
 */
export function W20bMoneyInList() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const lists = useChecklists();
  const { masked } = useMask();
  const [sheet, setSheet] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(되돌릴 수 없음)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody });
  const [saving, setSaving] = useState(false);
  const ins = useQuery({ queryKey: qk.moneyIns, queryFn: () => fetchMoneyIns() });
  const back = useBackOr(savingPaths.list);
  const currentUser = me.data;
  if (!currentUser) return <LoadingFrame current="salary" sub="detail" />;
  const m = (v: number) => money(v, masked);
  const meId = currentUser.id;
  const starterId = space.data?.created_by ?? meId;
  const profile = (person: { id: string; nickname: string | null }) => (
    <PersonDot name={person.nickname ?? ''} starter={person.id === starterId} userId={person.id} />
  );
  const visiblePartner = space.data?.couple_state === 'connected' ? partner.data : null;
  const records = (ins.data ?? []).filter(
    (r) => r.owner_user_id === meId || r.owner_user_id === visiblePartner?.id,
  );
  // 2026-12-17 사용자 결정 “새로 추가된 기록이 아래로 추가돼야 자연스러울 듯”:
  // 서버는 최근 받은 날부터 주지만(`fetchMoneyIns`, 다른 화면은 그대로) 이 목록만 오래된 것부터 그린다
  const listed = [...records].reverse();
  const list = (lists.data ?? []).find((c) => c.owner_user_id === null);
  const today = todayKst();
  const inCurrentCycle = list && list.cycle_start <= today;
  const from = inCurrentCycle ? list.cycle_start : `${today.slice(0, 8)}01`;
  const inCycle = records.filter((r) => r.received_on >= from && r.received_on <= today);
  const sum = inCycle.reduce((t, r) => t + r.amount, 0);
  const meIncome = currentUser.monthly_income ?? 0;
  const recordedSalaries = new Set(
    inCycle.filter((r) => r.source === 'payday_auto').map((r) => r.owner_user_id),
  );
  // 아직 자동 기록되지 않은 월 수입은 다른 수입 기록이 있어도 각각 표시한다.
  const beforeAuto = !!ins.data && !list?.auto_income_at;
  const baseLines = beforeAuto
    ? defaultIncomeLines(
        currentUser,
        visiblePartner,
        inCurrentCycle ? list.cycle_start : today,
      ).filter(
        (line) => !recordedSalaries.has(line.key === 'me' ? meId : (visiblePartner?.id ?? '')),
      )
    : [];
  const paydayEditable =
    beforeAuto && !!list && list.cycle_end >= today && !recordedSalaries.has(meId);
  /** 내 월 수입 기본값 줄(월 수입이 0원이면 없음) */
  const myBaseLine = baseLines.some((line) => line.key === 'me');
  const saveIncome = async (checklist: string, amount: number) => {
    if (saving) return;
    if (!isOnline()) return toast(sharedCopy.needOnline);
    setSaving(true);
    try {
      await setPaydayIncome(checklist, amount);
      track('payday_income_set', { amount_band: amountBand(amount), zero: amount === 0 });
      await refreshChecks(qc);
      setSheet(false);
    } catch {
      toast(copy.failed);
    } finally {
      setSaving(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await deleteMoneyIn(id);
      track('money_in_deleted', { distributed: false });
      await refreshMoneyIn(qc);
      // 2026-12-04 사용자 결정: 지우기는 확인창으로 묻고 되돌리기 Toast는 없앰
      toast(copy.moneyInDeleted);
    } catch {
      toast(copy.failed);
    }
  };
  const summaryAmount = sum + baseLines.reduce((total, line) => total + line.amount, 0);
  // 기록도 기본값 줄도 없어 화면 전체가 빈 상태(아래 고정 주 버튼 “수입 입력하기”가 다음 행동 하나)
  const listEmpty =
    !ins.isLoading && !(ins.isError && !ins.data) && !records.length && !baseLines.length;
  const summary = (
    <section className="hg-fdhero" aria-label={copy.incomeCardLabel}>
      <p className="hg-fdhero__label">{copy.incomeCardLabel}</p>
      {/* 2026-12-17 사용자 결정 “수입 기록에서 내 월 수입은 고치기 가능하도록”: 고치는 자리는 아래 ‘월 수입’ 줄이다.
          월 수입이 0원이라 그 줄이 없을 때만 큰 금액이 고치는 길이 된다 */}
      <p className="hg-fdhero__amt">
        {paydayEditable && !myBaseLine ? (
          <button
            type="button"
            className="hg-fdhero__edit"
            aria-label={`${copy.incomeEditLabel}, ${m(meIncome)}`}
            onClick={() => setSheet(true)}
          >
            {speakMasked(m(summaryAmount))}
          </button>
        ) : (
          speakMasked(m(summaryAmount))
        )}
      </p>
      {!listEmpty && (
        <AddRow
          block
          label={copy.moneyInGo}
          ariaLabel={copy.moneyInGo}
          onClick={() => nav(togetherPaths.moneyIn)}
        />
      )}
    </section>
  );
  const body = (
    <div key="l" className="hg-stack">
      <PageHeader
        title={copy.moneyInList}
        backLabel={copy.back}
        backTo={copy.listTitle}
        onBack={back}
      />
      <div className="hg-page">
        {summary}
        {ins.isLoading ? (
          <SkelRows
            rows={[
              [120, 72],
              [96, 72],
            ]}
          />
        ) : ins.isError && !ins.data ? (
          <section className="hg-card hg-card--fill hg-stack" role="status">
            <p className="hg-card__meta">{copy.loadFailed}</p>
            <button
              type="button"
              className="hg-btn hg-btn--link"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => void ins.refetch()}
            >
              {copy.retry}
            </button>
          </section>
        ) : records.length || baseLines.length ? (
          <div className="hg-list hg-list--plain">
            {baseLines.map((line) => {
              const mineRow = line.key === 'me';
              const person = mineRow ? currentUser : visiblePartner;
              // 2026-12-17 사용자 결정: 내 월 수입 줄은 눌러서 금액을 고친다(아직 기록되기 전일 때)
              const editable = mineRow && paydayEditable;
              return (
                <ListRow
                  key={line.key}
                  lead={person && profile(person)}
                  label={line.name}
                  sub={`${formatSlashDow(line.date)}, ${copy.incomeAuto}`}
                  value={`+${m(line.amount)}`}
                  onClick={editable ? () => setSheet(true) : undefined}
                />
              );
            })}
            {listed.map((r) => {
              const isMine = r.owner_user_id === meId;
              const person = isMine ? currentUser : visiblePartner;
              // 2026-12-17: ‘직접 정하기’로 이름을 붙인 기록은 종류 이름 대신 그 이름
              const kind = r.name?.trim() || copy.moneyInKinds[r.kind];
              const label = isMine ? kind : copy.partnerIncomeKind(person?.nickname ?? '', kind);
              const sub = [formatDateFull(r.received_on)];
              if (r.source === 'payday_auto') sub.push(copy.incomeAuto);
              const row = (
                <ListRow
                  lead={person && profile(person)}
                  label={label}
                  sub={sub.join(', ')}
                  value={`+${m(r.amount)}`}
                />
              );
              if (!isMine) return <div key={r.id}>{row}</div>;
              return (
                <div key={r.id} className="hg-row hg-page__menurow">
                  <div style={{ flex: 1, minWidth: 0 }}>{row}</div>
                  <Menu
                    label={copy.moneyInRowMenu(m(r.amount))}
                    actions={[
                      {
                        label: copy.moneyInEdit,
                        onSelect: () => nav(togetherPaths.moneyInEdit(r.id)),
                      },
                      // 2026-12-17 사용자 결정 “월 수입은 지우기가 되면 안 되는데”:
                      // 서버가 만든 월 수입 줄(자동)은 고치기만 하고 지우지 않는다
                      ...(r.source === 'payday_auto'
                        ? []
                        : [
                            {
                              label: copy.moneyInDelete,
                              danger: true,
                              onSelect: () => removeAsk.ask(kind, () => void remove(r.id)),
                            },
                          ]),
                    ]}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          // 화면 전체가 빈 상태: “수입 입력하기”는 아래 고정 주 버튼(2026-11-26 ‘빈 상태 A안’), 요약의 “+ 수입 입력하기”는 이때 숨김(다음 행동 하나)
          <EmptyState
            list
            page
            actionPlacement="bottom"
            title={copy.moneyInListEmpty}
            action={
              <Button variant="primary" block onClick={() => nav(togetherPaths.moneyIn)}>
                {copy.moneyInGo}
              </Button>
            }
          />
        )}
      </div>
      {sheet && paydayEditable && list && (
        <PaydayIncomeSheet
          initial={meIncome}
          busy={saving}
          onSave={(v) => void saveIncome(list.id, v)}
          onClose={() => setSheet(false)}
        />
      )}
    </div>
  );
  return (
    <>
      <MainFrame sub="detail" current="salary" columns={[body]} />
      {removeAsk.modal}
    </>
  );
}
