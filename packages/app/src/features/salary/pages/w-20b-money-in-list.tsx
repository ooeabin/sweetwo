import {
  deleteMoneyIn,
  fetchMoneyInPuts,
  fetchMoneyIns,
  qk,
  setPaydayIncome,
} from '@sweetwo/api';
import { isOnline } from '@sweetwo/api';
import { amountBand, formatDateFull, formatDot2, todayKst } from '@sweetwo/core';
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
  const puts = useQuery({ queryKey: qk.moneyInPuts, queryFn: fetchMoneyInPuts });
  const back = useBackOr(savingPaths.list);
  const currentUser = me.data;
  if (!currentUser) return <LoadingFrame current="salary" sub="detail" />;
  const m = (v: number) => money(v, masked);
  const meId = currentUser.id;
  const starterId = space.data?.created_by ?? meId;
  const profile = (person: { id: string; nickname: string | null }) => (
    <PersonDot
      name={person.nickname ?? ''}
      starter={person.id === starterId}
      userId={person.id}
    />
  );
  const mine = (ins.data ?? []).filter((r) => r.owner_user_id === meId);
  // 이번 사이클 수입 요약(2026-11-23 바탕 기준: W-02 수입 카드를 여기로 옮김). 두 사람 기록 합(2026-11-30 늘 공동)
  const list = (lists.data ?? []).find((c) => c.owner_user_id === null);
  const today = todayKst();
  const from = list?.cycle_start ?? `${today.slice(0, 8)}01`;
  const to = list?.cycle_end ?? today;
  const owners = [meId, ...(partner.data ? [partner.data.id] : [])];
  const inCycle = (ins.data ?? []).filter(
    (r) => owners.includes(r.owner_user_id) && r.received_on >= from && r.received_on <= to,
  );
  const sum = inCycle.reduce((t, r) => t + r.amount, 0);
  // 기록 0건 + 자동 기록 전이면 프로필 월급을 큰 금액으로 표시한다. 금액을 누르면 고칠 수 있다.
  const meIncome = me.data.monthly_income ?? 0;
  const base =
    !ins.isLoading && ins.data && inCycle.length === 0 && (!list || !list.auto_income_at)
      ? {
          amount: meIncome,
          lines: defaultIncomeLines(
            me.data,
            partner.data,
            list && list.cycle_start < today ? list.cycle_start : today,
          ),
          editable: !!list && list.cycle_end >= today,
        }
      : undefined;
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
    const put = puts.data?.[id] ?? 0;
    try {
      await deleteMoneyIn(id);
      track('money_in_deleted', { distributed: put > 0 });
      await refreshMoneyIn(qc);
      // 2026-12-04 사용자 결정: 지우기는 확인창으로 묻고 되돌리기 Toast는 없앰
      toast(put > 0 ? copy.moneyInDeletedPut : copy.moneyInDeleted);
    } catch {
      toast(copy.failed);
    }
  };
  const summaryAmount = base ? base.amount : sum;
  // 기록도 기본값 줄도 없어 화면 전체가 빈 상태(아래 고정 주 버튼 “수입 입력하기”가 다음 행동 하나)
  const listEmpty =
    !ins.isLoading && !(ins.isError && !ins.data) && !mine.length && !base?.lines.length;
  const summary = (
    <section className="hg-fdhero" aria-label={copy.incomeCardLabel}>
      <p className="hg-fdhero__label">{copy.incomeCardLabel}</p>
      <p className="hg-fdhero__amt">
        {base?.editable ? (
          <button
            type="button"
            className="hg-fdhero__edit"
            aria-label={`${copy.incomeEditLabel}, ${m(base.amount)}`}
            onClick={() => setSheet(true)}
          >
            {speakMasked(m(base.amount))}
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
        ) : mine.length || base?.lines.length ? (
          <div className="hg-list hg-list--plain">
            {/* 기록 0건 기본값 줄(저장 전): 누를 수 없음 */}
            {mine.length === 0 &&
              base?.lines.map((l) => {
                const person = l.key === 'me' ? currentUser : partner.data;
                return (
                  <ListRow
                    key={l.key}
                    lead={person && profile(person)}
                    label={l.name}
                    sub={`${formatDot2(l.date)}, ${copy.incomeAuto}`}
                    value={`+${m(l.amount)}`}
                  />
                );
              })}
            {mine.map((r) => {
              const put = puts.data?.[r.id] ?? 0;
              const sub = [formatDateFull(r.received_on)];
              if (r.source === 'payday_auto') sub.push(copy.incomeAuto);
              if (put > 0) sub.push(copy.moneyInPutOf(m(put)));
              return (
                <div key={r.id} className="hg-row hg-page__menurow">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <ListRow
                      lead={profile(currentUser)}
                      label={copy.moneyInKinds[r.kind]}
                      sub={sub.join(', ')}
                      value={`+${m(r.amount)}`}
                    />
                  </div>
                  <Menu
                    label={copy.moneyInRowMenu(m(r.amount))}
                    actions={[
                      {
                        label: copy.moneyInEdit,
                        onSelect: () => nav(togetherPaths.moneyInEdit(r.id)),
                      },
                      {
                        label: copy.moneyInDelete,
                        danger: true,
                        // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창
                        onSelect: () =>
                          removeAsk.ask(copy.moneyInKinds[r.kind], () => void remove(r.id)),
                      },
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
      {sheet && base?.editable && list && (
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
