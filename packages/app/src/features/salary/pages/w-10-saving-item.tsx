import { qk, trashGoals, updateGoal } from '@sweetwo/api';
import {
  formatDateFull,
  formatYm,
  kstDateOf as kstDay,
  leftover,
  lineOwnerSide,
  lineShares,
  ownerChoiceShown,
  planInputCheck,
  quickChips,
  SAVING_ART,
  savingKindByName,
  savingRemain,
  sharesToSave,
  type LineOwnerSide,
} from '@sweetwo/core';
import {
  Band,
  FormAmount,
  FormFold,
  FormFolds,
  FormSection,
  Icon,
  ListRow,
  PageHeader,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PersonDot } from '../../../shared/person';
import { useBackOr } from '../../../shared/back-or';
import { money, useMask } from '../../../shared/mask';
import { useLeaveConfirm, useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { NameWithArt } from '../name-art';
import { planPath, salaryPaths, savingPaths, togetherPaths } from '../paths';
import { useTogetherRealtime } from '../together';
import { useMe, usePartner, useSavingRealtime, useSplits } from '../data';
import { trackSharedGoal, useSavingItems } from '../saving';
import { toDraft, usePlanDraft } from '../plan-draft';
import { AchieveWatch, SavingAskSheet, SavingLoadError } from '../saving-parts';
import { MemoSheet, OwnerChoice } from '../receipt-parts';
import { AfterChoice } from './w-12a-saving-after';

// W-10 저금 항목 상세(20, ADR 0007). 머리(‹ 이름 확인) → 매달 금액 칸 → 누구 몫 → 접힌 줄 → 정보 → 항목 지우기.
// 2026-12-16 사용자 결정: 머리 오른쪽 ⋯(이름 바꾸기·메모·바로잡기·쓸 곳 메모·이 템플릿에서 빼기·그만 모으기)은 없애고
// 그 자리에 ‘확인’. 매달 금액·누구 몫은 이 화면에 들고 있다가 ‘확인’으로 그 템플릿 초안에 담는다
// (서버 저장은 W-01 ‘저장하기’). 고친 채 ‹나 접힌 줄로 떠나면 “그만둘까요?”로 묻고 버린다.
// 남의 몫 저금은 보기만(2026-11-30 줄 주인). 그만 모은 항목은 기록만. 상대 변경은 Realtime(S7-02)
export function W10SavingItem() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = useSavingItems();
  const { masked } = useMask();
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 줌)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody });
  const leaveAsk = useLeaveConfirm();
  const meQ = useMe();
  const partnerQ = usePartner();
  const splits = useSplits();
  // 저금 카드 ‘자세히 보기’(기한, 월 필요액, 예상, 남은 금액). 처음엔 접힘(2026-11-15 3차 검토)
  const [more, setMore] = useState(false);
  const [memoOpen, setMemoOpen] = useState(false);
  const [edit, setEdit] = useState<{
    amount?: number;
    starter?: number | null;
    userId?: string | null;
  }>({});
  const pending = useRef<{ mine: number; partner: number } | null>(null);
  const [badAmount, setBadAmount] = useState(false);
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const templateId = (state as { templateId?: string } | null)?.templateId;
  // 고치는 템플릿: W-01에서 왔으면 그 템플릿, 다른 길로 왔으면 이번 달 쓰는 템플릿
  const tpl =
    splits.data?.find((x) => x.id === templateId) ?? splits.data?.find((x) => x.is_active);
  const plan = usePlanDraft();
  useEffect(() => {
    if (tpl && plan.splitId !== tpl.id) plan.open(tpl.id, tpl.version, tpl.split_line);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tpl?.id, plan.splitId]);
  const returnTo = tpl ? salaryPaths.planOf(encodeURIComponent(tpl.id)) : salaryPaths.plan;
  useSavingRealtime(d.ready ? d.space.id : null);
  useTogetherRealtime(d.ready ? d.space.id : null);
  const m = (v: number) => money(v, masked);
  // 2026-12-04 사용자 제보 “템플릿에서 항목 삭제하기를 누르면 이번 달 월급 체크로 가는 게 이상함”:
  // 이 화면은 월급 템플릿 줄을 고치는 곳이라 ‹도, 지운 뒤도 템플릿으로 돌아간다
  const back = useBackOr(returnTo);
  // 못 불러오면 오류 카드 + 다시 시도(13 공통 상태 7번, 2026-11-12 S7-04)
  if (!d.ready && d.failed) return <SavingLoadError onBack={back} onRetry={d.retry} />;
  if (!d.ready) return <LoadingFrame current="salary" sub="detail" shape="form" />;
  const i = d.byId(id);
  // 방금 추가한 항목은 목록을 다시 받을 때까지 기다림
  if (!i && d.fetching) return <LoadingFrame current="salary" sub="detail" shape="form" />;
  if (!i) return <Navigate to={templateId ? returnTo : salaryPaths.checklist} replace />;
  const g = i.goal;
  const ask = params.get('ask');
  const closeAsk = () => {
    params.delete('ask');
    setParams(params, { replace: true });
  };
  const refresh = () =>
    Promise.all(
      [qk.goals, qk.splits, ['pay_checklist'], qk.goalSaved, qk.trash].map((k) =>
        qc.invalidateQueries({ queryKey: k }),
      ),
    );
  const nameOf = (uid: string | null) => (uid === d.meId ? d.myName : uid ? d.partnerName : '');
  const closed = i.state === 'closed';
  // 연결됐거나 공동 저금이면 월 필요액은 둘이 같이(2026-11-14, 2026-11-30 늘 공동)
  const together = d.joined || i.owner === 'ours';
  // 해제 대기 중: 고칠 수 있는 사람에게도 버튼은 보이되 비활성(20 W-10 예외, S7-09)
  const locked = i.mayEdit && d.pending;
  const showEdit = i.canEdit || locked;
  // 2026-12-04 ‘상세는 추가 화면처럼’: 고칠 수 있을 때만 금액 칸 + 접힌 줄, 아니면 읽기 전용 목록 줄
  const canForm = i.canEdit && !locked && !closed;
  // 그 템플릿 초안의 이 항목 줄(이 템플릿에서 빼 뒀으면 없음 → ‘확인’이 다시 넣는다)
  const draftLines =
    plan.splitId && plan.splitId === tpl?.id ? plan.lines : (tpl?.split_line ?? []).map(toDraft);
  const dLine = draftLines.find((l) => l.kind === 'saving' && l.goalId === g.id);
  const baseAmount = dLine?.amount ?? i.monthly;
  const baseOwner = dLine ? (dLine.userId ?? null) : g.owner_user_id;
  const baseStarter = dLine ? (dLine.starter ?? null) : null;
  const monthly = edit.amount ?? baseAmount;
  const ownerNow = edit.userId !== undefined ? edit.userId : baseOwner;
  const starterNow = edit.starter !== undefined ? edit.starter : baseStarter;
  const dirty =
    monthly !== baseAmount || ownerNow !== baseOwner || (starterNow ?? null) !== baseStarter;
  // ‘같이’면 내 몫·상대 몫 두 칸(2026-12-07 ADR 0013, W-01d와 같음. 2026-12-16 사용자 결정 “같이 클릭했을 때는 각각 금액 입력하는 인풋”)
  const starterId = d.space.created_by;
  const connected = ownerChoiceShown(d.space.couple_state) && !!partnerQ.data;
  const sh =
    connected && ownerNow == null
      ? lineShares({ amount: monthly, starter_amount: starterNow }, { me: d.meId, starterId })
      : null;
  const soloName =
    connected && ownerNow != null ? (ownerNow === d.meId ? d.myName : d.partnerName) : undefined;
  const income = (meQ.data?.monthly_income ?? 0) + (partnerQ.data?.monthly_income ?? 0);
  const left0 = leftover(
    income,
    draftLines
      .filter((l) => l !== dLine)
      .map((l) => ({ kind: l.kind, amount: l.amount, goalId: l.goalId ?? null })),
  );
  const left = left0 - monthly;
  const monthlyOver = left < 0 && monthly > baseAmount;
  const setMonthly = (v: number) => {
    // 늘려서 월 수입을 넘으면 담지 않음(06 3-3, core planInputCheck)
    const bad = planInputCheck({ left0, before: baseAmount, after: v }).blocked;
    setBadAmount(bad);
    setEdit((e) => ({ ...e, amount: v }));
  };
  // 두 칸: 어느 칸이 바뀌든 둘을 합쳐 총액·시작한 사람 몫으로(좁은 창 시트의 잇단 커밋을 마이크로태스크로 모음).
  // 총액이 1만 원 단위가 아니면 담지 않음(각 칸은 1만 원 단위가 아니어도 됨)
  const setShares = (patch: { mine?: number; partner?: number }) => {
    const cur = pending.current ?? { mine: sh?.mine ?? 0, partner: sh?.partner ?? 0 };
    pending.current = { ...cur, ...patch };
    queueMicrotask(() => {
      const p = pending.current;
      if (!p) return;
      pending.current = null;
      const total = p.mine + p.partner;
      const bad =
        total % 10_000 !== 0 || planInputCheck({ left0, before: baseAmount, after: total }).blocked;
      setBadAmount(bad);
      if (bad) return;
      const v = sharesToSave({ mine: p.mine, partner: p.partner }, { me: d.meId, starterId });
      setEdit((e) => ({ ...e, amount: v.amount, starter: v.starter }));
    });
  };
  const commit = () => {
    if (!dirty || badAmount || !tpl) return;
    if (dLine && plan.splitId === tpl.id) plan.set(dLine.key, { amount: monthly, starter: starterNow, userId: ownerNow });
    else
      plan.add({
        kind: 'saving',
        goalId: g.id,
        amount: monthly,
        starter: starterNow,
        userId: ownerNow,
      });
    if (templateId) back();
    else nav(returnTo);
  };
  /** 고친 채 다른 화면으로 가면 묻는다(가면 이 화면에서 고친 것은 버려진다) */
  const go = (to: string) => leaveAsk.tryLeave(dirty, () => nav(to, { state }));

  // 목표 금액 줄은 그만 모은 저금이 아닐 때만
  const showTarget = !closed;
  const remain = savingRemain({ target: i.target, saved: i.saved, deadline: g.deadline });
  // ‘매달 금액 바꾸기’ → W-01 영수증에서 이 저금 줄 금액 시트를 연 채(2026-11-09, 여유 자금을 같이 봄)
  const splitTo = planPath({ line: id });
  // 2026-12-04 사용자 결정 “항목 삭제하는 기능도 여기 있어야 할 듯”: ⋯ 안에만 있던 지우기를 화면 맨 아래 빨간 글자 버튼으로
  const removeItem = () =>
    void trashGoals([g.id])
      .then(() => {
        trackSharedGoal(d);
        // 2026-12-04: 지우기는 확인창으로 물었고(아래 removeAsk) 되살리기는 설정 › 휴지통에서
        toast(copy.removed);
        nav(returnTo, { replace: true });
        return refresh();
      })
      .catch(() => toast(copy.loadFailed));
  // 메모는 항목(goal) 것이라 템플릿 초안이 아니라 바로 저장한다(예전 메모 화면 W-10a와 같음)
  const saveMemo = (memo: string | null) =>
    void updateGoal(g.id, { memo })
      .then(() => {
        trackSharedGoal(d);
        toast(copy.memoChanged);
        return refresh();
      })
      .catch(() => toast(copy.saveFailed, { label: copy.retry, onClick: () => saveMemo(memo) }));

  const body = (
    <div key="l" className="hg-stack hg-goaldetail">
      <AchieveWatch />
      <PageHeader
        // 2026-12-16 사용자 결정 “추가 상세 화면에서도 항목 이름 앞에 이모지”: W-01 줄과 같은 칩 그림
        // (종류 칩으로 고른 이름만. 직접 정한 이름은 그림이 없어 자리도 없다)
        title={
          <NameWithArt
            name={g.name}
            art={(() => {
              const chip = savingKindByName(g.name, copy.chipNames);
              return chip ? SAVING_ART[chip] : undefined;
            })()}
          />
        }
        backLabel={copy.back}
        backTo={copy.tabTitle}
        onBack={() => leaveAsk.tryLeave(dirty, back)}
        // 2026-12-16 사용자 결정: ⋯ 대신 ‘확인’(고친 게 있을 때만). 템플릿 초안에 담기만 한다
        action={
          canForm ? (
            <button
              type="button"
              className="hg-btn hg-headaction hg-headaction--save"
              disabled={!dirty || badAmount}
              onClick={commit}
            >
              {copy.detailApply}
            </button>
          ) : undefined
        }
      />
      <div className="hg-page hg-page--w10">
        {/* 맨 위 회색 한 줄(W-01 파트너 탭과 같음, 2026-11-12 S7-08·S7-09) */}
        {!i.mayEdit ? (
          <p className="hg-q__help" style={{ margin: 0 }}>
            {copy.partnerItem(i.ownerName)}
          </p>
        ) : closed ? (
          <p className="hg-q__help" style={{ margin: 0 }}>
            {copy.closedNote}
          </p>
        ) : (
          locked && (
            <p className="hg-q__help" style={{ margin: 0 }}>
              {copy.itemPending}
            </p>
          )
        )}
        {/* 2026-12-04 사용자 결정으로 ‘모은 금액’ 머리(큰 금액·진행 막대·목표 줄)는 없앰: 여기는 월급 템플릿 줄을 고치는 화면 */}
        {/* 2026-12-04 사용자 결정 “상세 보기 넘어갔을 때 화면은 저축·투자 추가 화면과 유사하게”:
            매달 금액은 화면에서 바로 고치는 칸(FormAmount + 빠른 칩), 나머지는 접힌 줄(FormFolds).
            고칠 수 없는 줄(파트너 몫·해제 대기·그만 모은 것)은 예전처럼 읽기 전용 목록 줄 */}
        {canForm ? (
          <div className="hg-form hg-form--inline">
            <FormSection
              title={copy.formMonthlyQ}
              aside={left > 0 ? `${copy.leftoverLabel} ${m(left)}` : undefined}
            >
              <FormAmount
                // 2026-12-17 사용자 결정 “같이가 아닌 항목에도 누구 몫인지 이름”: 한 사람 몫이면 칸 위에 그 사람 이름
                label={sh ? d.myName : (soloName ?? copy.formMonthlyQ)}
                showLabel={!!sh || !!soloName}
                sheetTitle={copy.formMonthlyKeypad}
                closeLabel={copy.close}
                confirmLabel={copy.ok}
                value={sh ? sh.mine : monthly}
                onChange={sh ? (v) => setShares({ mine: v ?? 0 }) : (v) => setMonthly(v ?? 0)}
                second={
                  sh
                    ? {
                        label: d.partnerName,
                        value: sh.partner,
                        onChange: (v) => setShares({ partner: v ?? 0 }),
                        allowZero: true,
                      }
                    : undefined
                }
                quick={sh ? undefined : quickChips.monthly}
                invalid={monthlyOver}
                error={monthlyOver ? copy.overIncomeSpoken(m(-left)) : undefined}
              />
            </FormSection>
            {/* 2026-12-16 사용자 결정: 상세에서도 누구 몫을 고른다(W-01d와 같이 ‘매달 얼마씩?’ 바로 아래) */}
            {ownerChoiceShown(d.space.couple_state) && (
              <FormSection title={copy.ownerQ}>
                <OwnerChoice
                  value={lineOwnerSide(ownerNow, d.meId)}
                  onChange={(v: LineOwnerSide) =>
                    setEdit((e) => ({
                      ...e,
                      userId:
                        v === 'together' ? null : v === 'me' ? d.meId : (partnerQ.data?.id ?? null),
                    }))
                  }
                  partnerName={d.partnerName}
                  myName={d.myName}
                  title={false}
                />
              </FormSection>
            )}
            <FormFolds>
              {showTarget && (
                <FormFold
                  label={copy.rowTarget}
                  value={i.target !== null ? m(i.target) : undefined}
                  placeholder={copy.rowSet}
                  onClick={() =>
                    go(
                      i.target === null
                        ? `${savingPaths.edit(id, 'amount')}?first=1`
                        : savingPaths.edit(id, 'amount'),
                    )
                  }
                />
              )}
              {showTarget && i.target !== null && i.state !== 'achieved' && (
                <FormFold
                  label={copy.rowDeadline}
                  value={i.deadline ? formatYm(i.deadline) : undefined}
                  placeholder={copy.rowSet}
                  onClick={() => go(savingPaths.edit(id, 'deadline'))}
                />
              )}
              {/* 2026-12-04 사용자 결정 “이미 모은 금액은 왜 없어 여기?” + “모은 금액이라고 하면 다른 곳이랑 명칭이 달라지잖아”:
                  저축·투자 추가(W-11)와 같은 이름 ‘이미 모은 금액’으로, 값은 만들 때 넣은 그 금액(`start_saved`).
                  그 뒤로 달라진 금액은 바로잡기(W-10b)로 맞추므로 누르면 그 화면으로 간다(2026-11-09 ‘만들 때만 한 번’) */}
              <FormFold
                label={copy.foldStart}
                value={m(g.start_saved ?? 0)}
                onClick={() => go(`${togetherPaths.adjust(id)}/1`)}
              />
              {/* 2026-12-17 사용자 결정 “메모 입력하기 눌렀을 때 바텀 모달로”: 다른 화면으로 가지 않고 시트(W-01d와 같음) */}
              <FormFold
                label={copy.foldMemo}
                value={g.memo || undefined}
                placeholder={copy.foldWrite}
                onClick={() => setMemoOpen(true)}
              />
            </FormFolds>
          </div>
        ) : (
          <div className="hg-list hg-list--plain">
            {showTarget && i.target !== null && i.state !== 'achieved' && i.deadline && (
              <ListRow
                label={copy.rowDeadline}
                sub={remain ? copy.remainMore(m(remain.remain)) : undefined}
                value={formatYm(i.deadline)}
                soft
              />
            )}
            {!closed && <ListRow label={copy.rowMonthly} value={m(i.monthly)} soft />}
            {showTarget && i.target !== null && (
              <ListRow label={copy.rowTarget} value={m(i.target)} soft />
            )}
          </div>
        )}
        {showTarget &&
          i.target !== null &&
          i.state !== 'achieved' &&
          (i.need !== null || i.eta || (i.late !== null && showEdit)) && (
            <>
              <button
                type="button"
                className="hg-btn hg-btn--link hg-page__more"
                // 2026-12-04: 접힌 줄 묶음에 붙어 보이지 않게 한 칸 띄움
                style={{ marginTop: 'var(--space-3)' }}
                aria-expanded={more}
                aria-controls="w-10-more"
                onClick={() => setMore((x) => !x)}
              >
                {more ? copy.foldClose : copy.foldOpen}
                <Icon name={more ? 'chevron-up' : 'chevron-down'} size={16} />
              </button>
              {more && (
                <div id="w-10-more" className="hg-page__fold">
                  {i.need !== null && (
                    <span className="hg-page__foldline">
                      {together
                        ? copy.needPerMonthTogether(m(i.need), i.monthly ? m(i.monthly) : undefined)
                        : copy.needPerMonth(m(i.need), i.monthly ? m(i.monthly) : undefined)}
                    </span>
                  )}
                  {/* 예상(20 W-10 3a): “지금 속도면 …에 다 모아요” 한 번만 */}
                  {i.eta && (
                    <span className="hg-page__foldline">{copy.etaAt(formatYm(i.eta))}</span>
                  )}
                  {/* 월 필요액 > 매달 금액이면 할 일(2026-11-09, 배지 아님). 기한 바꾸기는 위 기한 줄에 */}
                  {i.late !== null && showEdit && (
                    <button
                      type="button"
                      className="hg-btn hg-btn--link"
                      style={{ alignSelf: 'flex-start' }}
                      disabled={locked}
                      onClick={() => nav(splitTo)}
                    >
                      {copy.changeMonthly}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        {/* 2026-12-04 사용자 결정 “여기서 체크하는 건 자연스럽지 않음, 템플릿 만드는 화면이잖아”: ‘이번 달’ 줄은 없앰(확인은 W-02) */}
        {/* 달성했는데 아직 고르지 않았으면 W-12a와 같은 질문(20 W-10 5번) */}
        {i.state === 'achieved' && i.canEdit && <AfterChoice item={i} />}
        {/* 2026-12-04 사용자 결정 “모은 내역도 마찬가지로 제거”: 이 화면은 템플릿 줄을 고치는 곳이라 기록은 두지 않는다 */}
        {/* 정보(2026-11-23 바탕 기준): 라벨-값 두 줄 */}
        <Band />
        <section className="hg-page__info" aria-label={copy.info}>
          <div className="hg-fdinfo">
            <span>{copy.createdOnLabel}</span>
            <span>{formatDateFull(kstDay(g.created_at))}</span>
          </div>
          {g.created_by && (
            <div className="hg-fdinfo">
              <span>{copy.createdByLabel}</span>
              {/* 2026-12-04 사용자 결정 “만든 사람 닉네임 앞에 프로필 사진도” */}
              <span className="hg-row" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
                <PersonDot
                  name={g.created_by === d.meId ? d.myName : nameOf(g.created_by)}
                  starter={g.created_by === d.space.created_by}
                  userId={g.created_by}
                  size="sm"
                />
                {g.created_by === d.meId ? d.myName || copy.createdByMe : nameOf(g.created_by)}
              </span>
            </div>
          )}
        </section>
        {/* 2026-12-04 사용자 결정 “항목 삭제하는 기능도 여기 있어야 할 듯”: 위험한 동작이라 화면 맨 아래 */}
        {canForm && (
          <button
            type="button"
            className="hg-btn hg-btn--link hg-btn--danger-text"
            style={{ alignSelf: 'center', marginTop: 'var(--space-4)' }}
            aria-label={copy.removeLineLabel(g.name)}
            onClick={() => removeAsk.ask(g.name, removeItem)}
          >
            {copy.removeLine}
          </button>
        )}
        {/* W-11 끝(20 W-11 고친 점): 미합류면 초대 */}
        {ask === 'invite' && <SavingAskSheet onClose={closeAsk} />}
        {memoOpen && (
          <MemoSheet
            value={g.memo ?? ''}
            onClose={() => setMemoOpen(false)}
            onDone={(v) => {
              setMemoOpen(false);
              if ((v || null) !== (g.memo ?? null)) saveMemo(v || null);
            }}
          />
        )}
        {removeAsk.modal}
        {leaveAsk.modal}
      </div>
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
