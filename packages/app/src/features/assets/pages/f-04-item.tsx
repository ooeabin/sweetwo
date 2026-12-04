import {
  AssetForbiddenError,
  fetchAssetHistory,
  qk,
  restoreAsset,
  trashAsset,
  updateAsset,
  updateIfUnchanged,
} from '@sweetwo/api';
import {
  conflictDecision,
  formatDateFull,
  formatDot,
  formatYm,
  hasPrincipal,
  parsePaidCount,
  parseRate,
  partnerLabel,
  todayKst,
} from '@sweetwo/core';
import {
  AmountInput,
  Badge,
  Band,
  BottomSheet,
  Button,
  ChoiceCards,
  ConflictChoice,
  DateSheet,
  Field,
  LineChart,
  ListRow,
  Menu,
  PageHeader,
  SectionHeader,
  StickyBar,
} from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { changeBand, track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { carryToast, quietly, toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { shareOptions } from './f-03e-share';
import { copy } from '../copy';
import { canEdit, ownerOf, useAssetsData, useRefreshAssets } from '../data';
import { assetGroupPath } from '../groups';
import { useBackOr } from '../../../shared/back-or';

type Vis = 'all' | 'sum' | 'private';

// F-04 항목 상세·수정(23 F-04 1·2·3·5·6·7번): 금액(누르면 그 자리에서 수정, Esc 취소), 공개 범위(내 명의만),
// 안 판 수익(원금 있는 투자·부동산), 월별 기록, 삭제(휴지통 + 되돌리기).
// 유형별 값(만기일, 납입 회차, 금리, 월 납입·상환액)도 누르면 그 자리에서 입력칸 + ‘저장’(3번, Esc 취소).
// 파트너 명의는 볼 수만. 금액 그래프(등록 이후 월별), 투자·부동산은 ‘팔았어요’(F-04b~d)·‘시세 바꾸기’.
// 수정 내역은 직접 고친 것만, 날짜와 고친 사람.
type ValueField = 'maturity_date' | 'paid_count' | 'interest_rate' | 'monthly_payment';
type Patch = Parameters<typeof updateAsset>[1];

export function F04Item() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const d = useAssetsData();
  const refresh = useRefreshAssets();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const history = useQuery({ queryKey: qk.assetHistory(id), queryFn: () => fetchAssetHistory(id) });
  const [editAmount, setEditAmountRaw] = useState<number | null | undefined>(undefined);
  // 금액 고치기를 열 때의 값(30 동기화 2장 충돌 판정 기준)과 충돌(파트너가 1분 안에 바꿈)
  const [openedAmount, setOpenedAmount] = useState<number | null>(null);
  const [conflict, setConflict] = useState<{ mine: number; theirs: number } | null>(null);
  const setEditAmount = (v: number | null | undefined) => {
    if (v === undefined) setConflict(null);
    setEditAmountRaw(v);
  };
  const startEdit = (v: number) => {
    setOpenedAmount(v);
    setConflict(null);
    setEditAmountRaw(v);
  };
  const [editVis, setEditVis] = useState(false);
  // 3번 값 수정: 고르고 있는 값과 입력 중인 글자(월 납입·상환액은 금액 칸)
  const [field, setField] = useState<ValueField | null>(null);
  const [draft, setDraft] = useState('');
  const [draftAmount, setDraftAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const a = d.items.find((x) => x.id === id);
  // ‹ = 온 곳(앱 안에서 왔으면 back), 바로 열렸으면 그 종류 목록(F-02). 지워서 빈 종류가 되면 F-02가 F-01로 넘김
  const back = useBackOr(a ? assetGroupPath(a.grp) : '/assets');

  if (d.loading) return <LoadingFrame sub="detail" current="assets" />;
  if (!a) return <Navigate to="/assets" replace />;
  const o = ownerOf(a, d);
  const editable = canEdit(a, d.me?.id);
  // 만기일이 지났는데 아직 정리 안 함(2026-11-11): 홈 띠는 30일 뒤 내려가니 상세에서도 F-04a로
  const maturedOpen =
    editable &&
    a.side === 'asset' &&
    a.kind !== 'deposit_money' &&
    a.status === 'held' &&
    !!a.maturity_date &&
    a.maturity_date <= todayKst();
  const mine = a.owner_user_id === d.me?.id;

  // 저장 실패(13 공통 상태 10번): “저장하지 못했어요” + 원래 값으로(입력칸을 닫아 서버 값을 보임).
  // 서버가 권한 밖이라 거절(0행, 명의 잠금)하면 8번 “{파트너}님 항목이라 볼 수만 있어요”(2026-11-12 S8-16)
  const run = async (act: () => Promise<unknown>, done?: string, undo?: Patch) => {
    if (busy) return false;
    setBusy(true);
    try {
      await act();
      await refresh();
      await history.refetch();
      if (done) toast(done, undo ? undoAction(undo) : undefined);
      return true;
    } catch (e) {
      toast(
        e instanceof AssetForbiddenError
          ? copy.readOnly(d.couple?.partnerName ?? '')
          : copy.saveFailed,
      );
      setEditAmount(undefined);
      setField(null);
      await refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };
  // 저장 Toast ‘되돌리기’(6초, 13 공통 상태 14번, 2026-11-12 S8-05): 고치기 전 값으로 다시 저장 + change_reverted
  const undoAction = (prev: Patch) => {
    const at = Date.now();
    return {
      label: copy.undo,
      onClick: () => {
        track('change_reverted', {
          item_type: 'asset',
          entry: 'toast',
          reverted_whose: 'self',
          hours_since_change: Math.floor((Date.now() - at) / 3_600_000),
        });
        quietly(
          updateAsset(a.id, prev)
            .then(refresh)
            .then(() => history.refetch()),
        );
      },
    };
  };
  // 금액 저장: 열 때 값이 서버에 그대로일 때만. 파트너가 1분 안에 바꿨으면 충돌 선택, 그 밖은 마지막 저장 우선
  const saveAmount = (force = false) => {
    if (editAmount === undefined || editAmount === null) return;
    const patch = { amount: editAmount, estimated: false };
    const prev = { amount: a.amount, estimated: a.estimated };
    let saved = false;
    void run(async () => {
      if (!force) {
        const r = await updateIfUnchanged('asset', a.id, patch, {
          amount: openedAmount ?? a.amount,
        });
        const dec = r.ok
          ? 'same'
          : conflictDecision(r.current, { amount: editAmount }, d.me?.id ?? '');
        if (!r.ok && dec === 'choose') {
          setConflict({ mine: editAmount, theirs: r.current.amount });
          return;
        }
        if (dec === 'same') return void (saved = true);
      }
      await updateAsset(a.id, patch);
      saved = true;
    }).then((ok) => {
      if (!ok || !saved) return;
      toast(copy.saved, undoAction(prev));
      // 32 4-5 fact_value_changed(자산·부채 금액)
      track('fact_value_changed', {
        field: a.side,
        change_band: changeBand(prev.amount, patch.amount),
        source_screen: 'F-04',
      });
      setEditAmount(undefined);
    });
  };
  const remove = () =>
    void run(async () => {
      await trashAsset(a.id);
      carryToast(copy.removed, {
        label: copy.undo,
        onClick: () => {
          // 32 4-7 trash_restored(Toast ‘되돌리기’, 2026-11-12 S8-07)
          track('trash_restored', {
            item_type: 'asset',
            days_in_trash: 0,
            relinked: false,
            entry: 'toast',
          });
          quietly(restoreAsset(a.id).then(refresh));
        },
      });
      back();
    });

  const gain = hasPrincipal(a.grp) && a.principal !== null ? a.amount - a.principal : null;
  // 시세 바꾸기·팔았어요: 투자·부동산만, 전·월세 보증금은 팔거나 시세가 바뀌는 것이 아니라 뺌(2026-11-04)
  const market =
    editable && a.side === 'asset' && hasPrincipal(a.grp) && a.kind !== 'deposit_money';
  const nameOf = (uid: string | null) =>
    uid === d.me?.id ? (d.me?.nickname ?? '') : partnerLabel(d.partnerProfile?.nickname);
  // 금액 그래프: 달마다 마지막 기록(등록 이후)
  const byMonth = new Map<string, number>();
  for (const h of [...(history.data ?? [])].sort((x, y) =>
    x.recorded_at < y.recorded_at ? -1 : 1,
  ))
    byMonth.set(todayKst(new Date(h.recorded_at)).slice(0, 7), h.amount);
  const points = [...byMonth].map(([ym, v]) => ({ label: formatYm(`${ym}-01`), value: v }));
  const manual = (history.data ?? []).filter((h) => h.source === 'manual');
  const open = (f: ValueField, v: string) => {
    setField(f);
    setDraft(v);
  };
  // 금리 0~30% 소수 1자리, 회차 0~999: F-03과 같은 core 규칙 하나(2026-11-12 D5 = A, S8-12)
  const valueError =
    field === 'interest_rate' && parseRate(draft) === 'bad'
      ? copy.rateInvalid
      : field === 'paid_count' && parsePaidCount(draft) === 'bad'
        ? copy.countInvalid
        : undefined;
  const valueOk = field === 'monthly_payment' ? draftAmount !== null : draft !== '' && !valueError;
  const saveValue = () => {
    if (!field || !valueOk || busy) return;
    const patch: Patch =
      field === 'maturity_date'
        ? { maturity_date: draft }
        : field === 'paid_count'
          ? { paid_count: Number(draft) }
          : field === 'interest_rate'
            ? { interest_rate: Number(draft), rate_estimated: false }
            : { monthly_payment: draftAmount };
    const prev: Patch =
      field === 'maturity_date'
        ? { maturity_date: a.maturity_date }
        : field === 'paid_count'
          ? { paid_count: a.paid_count }
          : field === 'interest_rate'
            ? { interest_rate: a.interest_rate, rate_estimated: a.rate_estimated }
            : { monthly_payment: a.monthly_payment };
    void run(() => updateAsset(a.id, patch), copy.saved, prev).then(() => setField(null));
  };
  const fieldLabel =
    field === 'maturity_date'
      ? copy.maturityLabel
      : field === 'paid_count'
        ? copy.countLabel
        : field === 'interest_rate'
          ? copy.rateLabel
          : a.side === 'debt'
            ? copy.repaymentLabel
            : copy.paymentLabel;
  // 값 고치기 시트(2026-11-24): 만기일은 날짜 휠, 금액은 금액 칸, 회차·금리는 글자 칸. 맨 아래 주 버튼 ‘저장’(Esc·닫기 = 취소)
  const today = todayKst();
  const ymd = (v: string) => {
    const [y = 0, mo = 1, dd = 1] = v.split('-').map(Number);
    return { y, m: mo, d: dd };
  };
  const mat = a.maturity_date ? ymd(a.maturity_date) : null;
  const editor =
    field === 'maturity_date' ? (
      // 2026-11-24 만기일은 달력 시트(고르면 바로 저장)
      <DateSheet
        title={fieldLabel}
        closeLabel={copy.close}
        today={today}
        value={a.maturity_date}
        initial={a.maturity_date ?? undefined}
        minYear={Math.min(Number(today.slice(0, 4)), mat?.y ?? 9999)}
        maxYear={Number(today.slice(0, 4)) + 40}
        onClose={() => setField(null)}
        onDone={(v) =>
          void run(() => updateAsset(a.id, { maturity_date: v }), copy.saved, {
            maturity_date: a.maturity_date,
          }).then(() => setField(null))
        }
      />
    ) : (
      field && (
        <BottomSheet
          title={fieldLabel}
          onClose={() => setField(null)}
          actions={
            <Button variant="primary" block disabled={!valueOk} loading={busy} onClick={saveValue}>
              {copy.saveEdit}
            </Button>
          }
        >
          <div
            className="hg-stack"
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveValue();
            }}
          >
            {field === 'monthly_payment' ? (
              <AmountInput
                label={fieldLabel}
                value={draftAmount}
                onChange={setDraftAmount}
                allowZero
                embedded
                autoFocus
              />
            ) : (
              <Field
                label={fieldLabel}
                inputMode={field === 'interest_rate' ? 'decimal' : 'numeric'}
                value={draft}
                onChange={(e) => setDraft(e.target.value.trim())}
                error={valueError}
                autoFocus
              />
            )}
          </div>
        </BottomSheet>
      )
    );
  const body = (
    <div className="hg-stack hg-detail" style={{ gap: 0 }}>
      {/* 2026-11-04 저금 항목 상세와 같은 머리: ‹ 이름 + ⋯(삭제). 묶음 이름 보조 줄과 아래 회색 삭제 버튼은 없앰 */}
      <PageHeader
        title={a.name}
        backLabel={copy.back}
        onBack={back}
        action={
          editable ? (
            <Menu
              label={copy.menu}
              actions={[{ label: copy.remove, danger: true, onSelect: remove }]}
            />
          ) : undefined
        }
      />
      {/* 2026-11-24 W-10과 같은 모양: 이름표 13 + 큰 금액 34 + 보조 한 줄 + 항목 줄(금액 고치기·시세 바꾸기·팔았어요). 오렌지 작은 버튼 없음 */}
      <div className="hg-page">
        {!editable && (
          <p className="hg-q__help" style={{ margin: 0 }}>
            {copy.readOnly(o.name)}
          </p>
        )}
        {maturedOpen && (
          <div className="hg-banner hg-banner--info" role="status">
            <span>{copy.maturedPast}</span>
            <Button variant="link" size="sm" onClick={() => nav(`/assets/${a.id}/matured`)}>
              {copy.maturedSettle}
            </Button>
          </div>
        )}
        <section className="hg-fdhero" aria-label={copy.amountLabel}>
          <span className="hg-fdhero__label">
            {copy.amountLabel} {a.estimated && <Badge kind="temp">{copy.estimatedTag}</Badge>}
          </span>
          {editAmount !== undefined ? (
            <div
              className="hg-stack"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditAmount(undefined);
                if (e.key === 'Enter') saveAmount();
              }}
            >
              <AmountInput
                label={copy.amountLabel}
                value={editAmount}
                onChange={setEditAmount}
                allowZero
                embedded
              />
              <div>
                <Button variant="link" onClick={() => setEditAmount(undefined)}>
                  {copy.cancel}
                </Button>
              </div>
              {conflict && (
                <ConflictChoice
                  title={copy.conflictQ}
                  body={copy.conflictBody(nameOf(a.updated_by))}
                  mine={{ label: copy.conflictMine, value: m(conflict.mine) }}
                  theirs={{
                    label: copy.conflictTheirs(nameOf(a.updated_by)),
                    value: m(conflict.theirs),
                  }}
                  busy={busy}
                  onMine={() => saveAmount(true)}
                  onTheirs={() => setEditAmount(undefined)}
                />
              )}
            </div>
          ) : (
            <span className="hg-fdhero__amt">{m(a.amount)}</span>
          )}
          {/* 7번 안 판 수익 “+120만 원(+12%)” / “원금 980만 원”(F-02 투자 묶음 줄과 같은 표기, 2026-11-12 S8-13) */}
          {gain !== null && a.principal !== null && (
            <p
              className="hg-fdhero__line"
              style={{ flexWrap: 'wrap', columnGap: 'var(--space-3)' }}
            >
              <b>
                {copy.investGain(
                  `${gain >= 0 ? '+' : '−'}${m(Math.abs(gain))}`,
                  a.principal > 0 ? Math.round((gain * 100) / a.principal) : null,
                )}
              </b>
              <span>{copy.principal(m(a.principal))}</span>
            </p>
          )}
        </section>
        {editable && editAmount === undefined && (
          <div className="hg-list hg-list--plain">
            <ListRow
              label={market ? copy.marketEdit : copy.amountEdit}
              onClick={() => startEdit(a.amount)}
            />
            {market && <ListRow label={copy.sold} onClick={() => nav(`/assets/${a.id}/sold`)} />}
          </div>
        )}
        {points.length >= 2 && (
          <>
            <Band />
            <LineChart
              flat
              label={copy.graph}
              points={points}
              format={m}
              name={a.name}
              plotLabel={copy.graph}
            />
          </>
        )}
        <Band />
        <div className="hg-list hg-list--plain">
          <ListRow
            label={copy.owner}
            value={
              <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                {o.name}
                {o.proxy && <Badge kind="temp">{copy.proxy}</Badge>}
              </span>
            }
          />
          <ListRow
            label={copy.createdLabel}
            value={formatDateFull(todayKst(new Date(a.created_at)))}
          />
          {a.maturity_date !== null && (
            <ListRow
              label={copy.maturityLabel}
              value={formatDateFull(a.maturity_date)}
              onClick={editable ? () => open('maturity_date', a.maturity_date ?? '') : undefined}
            />
          )}
          {a.paid_count !== null && (
            <ListRow
              label={copy.countLabel}
              value={`${a.paid_count}${copy.paidCountUnit}`}
              onClick={editable ? () => open('paid_count', String(a.paid_count)) : undefined}
            />
          )}
          {/* 매달 내는 돈이 금리보다 먼저(23 F-03g) */}
          {a.monthly_payment !== null && (
            <ListRow
              label={a.side === 'debt' ? copy.repaymentLabel : copy.paymentLabel}
              value={m(a.monthly_payment)}
              onClick={
                editable
                  ? () => {
                      setDraftAmount(a.monthly_payment);
                      open('monthly_payment', '');
                    }
                  : undefined
              }
            />
          )}
          {a.interest_rate !== null && (
            <ListRow
              label={
                a.rate_estimated ? (
                  <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                    {copy.rateLabel}
                    <Badge kind="temp">{copy.estimatedTag}</Badge>
                  </span>
                ) : (
                  copy.rateLabel
                )
              }
              value={`${a.interest_rate}%`}
              onClick={editable ? () => open('interest_rate', String(a.interest_rate)) : undefined}
            />
          )}
          {mine && (
            <ListRow
              label={copy.visLabel}
              value={copy.vis[a.visibility]}
              onClick={() => setEditVis((x) => !x)}
            />
          )}
        </div>
        {mine && editVis && (
          <ChoiceCards<Vis>
            label={copy.visTitle}
            value={a.visibility}
            onChange={(v) => {
              setEditVis(false);
              void run(() => updateAsset(a.id, { visibility: v }), copy.saved, {
                visibility: a.visibility,
              });
            }}
            autoAdvance={false}
            options={shareOptions()}
          />
        )}
        <Band />
        <section
          className="hg-stack"
          aria-label={copy.history}
          style={{ paddingTop: 'var(--space-6)' }}
        >
          <SectionHeader title={copy.history} />
          {manual.length === 0 && <p className="hg-help hg-empty__line">{copy.historyEmpty}</p>}
          {manual.length > 0 && (
            <div className="hg-list hg-list--plain">
              {manual.map((h) => (
                <ListRow
                  key={h.id}
                  label={
                    <span className="hg-help">
                      {copy.editedBy(
                        formatDot(todayKst(new Date(h.recorded_at))),
                        h.recorded_by ? nameOf(h.recorded_by) : '',
                      )}
                    </span>
                  }
                  value={<b>{m(h.amount)}</b>}
                />
              ))}
            </div>
          )}
        </section>
        {editAmount !== undefined && (
          <StickyBar>
            <Button
              variant="primary"
              block
              disabled={editAmount === null}
              loading={busy}
              onClick={() => saveAmount()}
            >
              {copy.saveEdit}
            </Button>
          </StickyBar>
        )}
      </div>
      {editor}
    </div>
  );
  return <MainFrame sub="detail" current="assets" columns={[body]} />;
}
