import {
  AssetForbiddenError,
  fetchAssetHistory,
  qk,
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
  quickChips,
  todayKst,
} from '@sweetwo/core';
import {
  AmountInput,
  Badge,
  Band,
  BottomSheet,
  Button,
  ConflictChoice,
  DateSheet,
  Field,
  LineChart,
  ListRow,
  Menu,
  PageHeader,
  SectionHeader,
  ShortText,
  StickyBar,
} from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { changeBand, track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { canEdit, ownerOf, useAssetsData, useRefreshAssets } from '../data';
import { assetFolds } from '../form-logic';
import { assetSidePath } from '../groups';
import { useBackOr } from '../../../shared/back-or';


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
  // 2026-12-22 ‘추가 흐름 정리’: F-03에서 파일을 만들고 바로 오면(?new=1) 금액 칸이 열린 채로 시작한다
  const [params, setParams] = useSearchParams();
  const justMade = params.get('new') === '1';
  const [editAmount, setEditAmountRaw] = useState<number | null | undefined>(
    justMade ? 0 : undefined,
  );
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
  // 3번 값 수정: 고르고 있는 값과 입력 중인 글자(월 납입·상환액은 금액 칸)
  const [field, setField] = useState<ValueField | null>(null);
  // 2026-12-22 사용자 결정 ‘수정 흐름 정리’: 이름을 고칠 길이 없어서(추가할 때 정한 이름이 끝이었다) 머리 ⋯에 넣는다
  const [renameDraft, setRenameDraft] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [draftAmount, setDraftAmount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody, busy });
  const a = d.items.find((x) => x.id === id);
  // ‹ = 온 곳(앱 안에서 왔으면 back), 바로 열렸으면 그 side 폴더 열기(F-02, 2026-12-20 ‘폴더 재구성’)
  const back = useBackOr(a ? assetSidePath(a.side) : '/assets');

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
  // 종류에 맞는 보조 값 줄(2026-12-21 ‘파일 먼저 만들기’로 F-03의 접힌 칸이 여기로 왔다)
  const folds = assetFolds({ side: a.side, grp: a.grp, kind: a.kind });

  // 저장 실패(13 공통 상태 10번): “저장하지 못했어요” + 원래 값으로(입력칸을 닫아 서버 값을 보임).
  // 서버가 권한 밖이라 거절(0행, 명의 잠금)하면 8번 “{파트너}님 항목이라 볼 수만 있어요”(2026-11-12 S8-16)
  const run = async (act: () => Promise<unknown>, done?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await act();
      await refresh();
      await history.refetch();
      if (done) toast(done);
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
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 값 수정은 되돌리기 없이 그냥 저장(저장 Toast ‘되돌리기’ 없앰)
  // 금액 저장: 열 때 값이 서버에 그대로일 때만. 파트너가 1분 안에 바꿨으면 충돌 선택, 그 밖은 마지막 저장 우선
  /**
   * 2026-12-21 사용자 결정 ‘파일 먼저 만들기’로 F-03에서 금액을 받지 않게 되면서,
   * 예전 F-03 6번 ‘잘 모르겠어요’(구간 칩 → 추정으로 저장)도 상세로 옮겼다
   */
  // 빠른 금액 칩: 집·대출처럼 금액대가 큰 묶음은 ‘+1,000만·+5,000만·+1억’, 그 밖은 ‘+1만~+100만’
  const bigAmount = a.grp === 'real_estate' || a.grp === 'housing_loan';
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
      toast(copy.saved);
      // 32 4-5 fact_value_changed(자산·부채 금액)
      track('fact_value_changed', {
        field: a.side,
        change_band: changeBand(prev.amount, patch.amount),
        source_screen: 'F-04',
      });
      setEditAmount(undefined);
      if (justMade) setParams({}, { replace: true });
    });
  };
  const saveName = () => {
    const next = (renameDraft ?? '').trim();
    if (!next || next === a.name) return setRenameDraft(null);
    void run(() => updateAsset(a.id, { name: next }), copy.saved).then((ok) => {
      if (ok) setRenameDraft(null);
    });
  };
  const remove = () =>
    void run(async () => {
      await trashAsset(a.id);
      // 지우기는 확인창으로 물었고(2026-12-04) 되살리기는 설정 › 휴지통에서
      toast(copy.removed);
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
  /**
   * 기록(2026-12-22 사용자 결정 “상세 보기에서는 지금껏 추가·수정·빼기 로그들을 확인”):
   * 서버는 바뀐 뒤 금액만 남기므로 바로 앞 기록과 견주어 **얼마가 늘고 줄었는지**를 함께 보여 준다
   */
  const sorted = [...(history.data ?? [])].sort((x, y) => (x.recorded_at < y.recorded_at ? -1 : 1));
  const deltaOf = (id: number) => {
    const i = sorted.findIndex((h) => h.id === id);
    if (i <= 0) return null;
    const diff = (sorted[i]?.amount ?? 0) - (sorted[i - 1]?.amount ?? 0);
    return diff === 0 ? null : diff;
  };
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
    void run(() => updateAsset(a.id, patch), copy.saved).then(() => setField(null));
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
          void run(() => updateAsset(a.id, { maturity_date: v }), copy.saved).then(() =>
            setField(null),
          )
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
  const renameSheet = renameDraft !== null && (
    <BottomSheet
      title={copy.renameTitle}
      onClose={() => setRenameDraft(null)}
      actions={
        <Button
          variant="primary"
          block
          disabled={!renameDraft.trim()}
          loading={busy}
          onClick={saveName}
        >
          {copy.saveEdit}
        </Button>
      }
    >
      <div
        className="hg-stack"
        onKeyDown={(e) => {
          if (e.key === 'Enter') saveName();
        }}
      >
        <ShortText
          label={copy.nameTitle}
          value={renameDraft}
          onChange={setRenameDraft}
          max={20}
          autoFocus
        />
      </div>
    </BottomSheet>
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
              actions={[
                { label: copy.rename, onSelect: () => setRenameDraft(a.name) },
                {
                  label: copy.remove,
                  danger: true,
                  // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 줌)
                  onSelect: () => removeAsk.ask(a.name, remove),
                },
              ]}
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
        {/* 2026-12-22 사용자 결정 “금액 인풋 정렬도 다른 화면들과 동일하게”: 다른 금액 화면처럼 큰 금액부터 — 
            위 작은 ‘금액’ 이름표는 없앴다(화면 이름은 머리 제목, 화면 읽기 이름은 이 묶음에 그대로).
            ‘추정’ 배지는 금액 아래 보조 줄로 */}
        <section className="hg-fdhero" aria-label={copy.amountLabel}>
          {editAmount !== undefined ? (
            <div
              className="hg-stack"
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditAmount(undefined);
                if (e.key === 'Enter') saveAmount();
              }}
            >
              {/* 2026-12-22 사용자 결정 “다른 화면에 있는 금액 인풋과 같도록, 퀵 버튼이랑 한글로 금액 적어 주는 거”:
                  빠른 금액 칩 + 칸 아래 한글 읽기(“2,300만 원”)는 AmountInput이 그대로 그린다.
                  같은 날 “잘 모르겠어요 제거하고”: 구간 칩(추정으로 저장)은 이 화면에서 없앴다 */}
              <AmountInput
                label={copy.amountLabel}
                value={editAmount}
                onChange={setEditAmount}
                quick={bigAmount ? quickChips.big : quickChips.small}
                allowZero
                embedded
              />
              {/* 2026-12-22 사용자 결정 “이 영역 없애기”: 방금 만든 파일을 열었을 때 금액 칸 아래 두던
                  글자 버튼 줄(‘나중에 입력할게요’·‘잘 모르겠어요’)은 없앴다 — 건너뛰려면 머리 ‹로 나가면 된다.
                  이미 있는 금액을 고칠 때는 ‘취소’·‘잘 모르겠어요’ 그대로 */}
              {!justMade && (
                <div className="hg-row" style={{ gap: 'var(--space-2)' }}>
                  <Button variant="link" onClick={() => setEditAmount(undefined)}>
                    {copy.cancel}
                  </Button>
                </div>
              )}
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
          ) : // 2026-12-22 사용자 결정 ‘수정 흐름 정리’: 큰 금액을 **바로 눌러** 고친다
          // (예전에는 아래 ‘금액 고치기’ 줄을 눌러야 해서 눈에 보이는 금액과 누르는 곳이 달랐다).
          // 파트너 명의는 보기만이라 버튼이 아니라 글자 그대로
          editable ? (
            <button
              type="button"
              className="hg-fdhero__amt hg-fdhero__amtbtn"
              aria-label={market ? copy.marketEdit : copy.amountEdit}
              onClick={() => startEdit(a.amount)}
            >
              {m(a.amount)}
            </button>
          ) : (
            <span className="hg-fdhero__amt">{m(a.amount)}</span>
          )}
          {a.estimated && (
            <p className="hg-fdhero__line">
              <Badge kind="temp">{copy.estimatedTag}</Badge>
            </p>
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
        {editable && editAmount === undefined && market && (
          <div className="hg-list hg-list--plain">
            <ListRow label={copy.sold} onClick={() => nav(`/assets/${a.id}/sold`)} />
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
              </span>
            }
          />
          {/* 2026-12-21 사용자 결정 ‘파일 먼저 만들기’: 종류에 맞는 보조 값(만기일·회차·월 납입액·금리)은
              아직 비어 있어도 줄을 두고 ‘정하기’로 보여 준다(예전에는 F-03에서 받아 값이 있을 때만 보였다) */}
          {(a.maturity_date !== null || folds.includes('maturity')) && (
            <ListRow
              label={
                a.kind === 'deposit_money' && a.maturity_date === null
                  ? copy.foldContract
                  : copy.maturityLabel
              }
              value={a.maturity_date !== null ? formatDateFull(a.maturity_date) : copy.foldPick}
              onClick={editable ? () => open('maturity_date', a.maturity_date ?? '') : undefined}
            />
          )}
          {(a.paid_count !== null || folds.includes('count')) && (
            <ListRow
              label={copy.countLabel}
              value={a.paid_count !== null ? `${a.paid_count}${copy.paidCountUnit}` : copy.foldPick}
              onClick={editable ? () => open('paid_count', String(a.paid_count ?? '')) : undefined}
            />
          )}
          {/* 매달 내는 돈이 금리보다 먼저(23 F-03g) */}
          {(a.monthly_payment !== null || folds.includes('payment')) && (
            <ListRow
              label={a.side === 'debt' ? copy.repaymentLabel : copy.paymentLabel}
              value={a.monthly_payment !== null ? m(a.monthly_payment) : copy.foldPick}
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
          {(a.interest_rate !== null || folds.includes('rate')) && (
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
              value={a.interest_rate !== null ? `${a.interest_rate}%` : copy.foldPick}
              onClick={
                editable ? () => open('interest_rate', String(a.interest_rate ?? '')) : undefined
              }
            />
          )}
          {/* 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’: 자산은 늘 둘 다 보므로 공개 범위 줄·고르기는 없앴다 */}
        </div>
        {/* 2026-12-22 사용자 결정 ‘쓸데없는 건 빼고 구조 맞추고’: 고친 적이 없으면 수정 내역 묶음을
            통째로 두지 않는다. ‘처음 입력한 날’도 이 묶음 끝으로 옮겼다 */}
        {manual.length > 0 && (
          <>
            <Band />
            <section
              className="hg-stack"
              aria-label={copy.history}
              style={{ paddingTop: 'var(--space-6)' }}
            >
              <SectionHeader title={copy.history} />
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
                    value={
                      <span className="hg-row" style={{ gap: 'var(--space-2)' }}>
                        {deltaOf(h.id) !== null && (
                          <span className="hg-help">
                            {copy.changeBy(
                              (deltaOf(h.id) ?? 0) > 0 ? '+' : '−',
                              m(Math.abs(deltaOf(h.id) ?? 0)),
                            )}
                          </span>
                        )}
                        <b>{m(h.amount)}</b>
                      </span>
                    }
                  />
                ))}
                <ListRow
                  label={<span className="hg-help">{copy.createdLabel}</span>}
                  value={formatDateFull(todayKst(new Date(a.created_at)))}
                />
              </div>
            </section>
          </>
        )}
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
      {renameSheet}
    </div>
  );
  return (
    <>
      <MainFrame sub="detail" current="assets" columns={[body]} />
      {removeAsk.modal}
    </>
  );
}
