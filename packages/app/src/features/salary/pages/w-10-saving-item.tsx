import {
  deleteSplitLine,
  qk,
  saveSplit,
  trashGoals,
} from '@sweetwo/api';
import {
  amountBand,
  formatDateFull,
  formatYm,
  kstDateOf as kstDay,
  leftover,
  planInputCheck,
  quickChips,
  SAVING_ART,
  savingKindByName,
  savingRemain,
  type SplitLineDraft,
} from '@sweetwo/core';
import {
  Band,
  FormAmount,
  FormFold,
  FormFolds,
  FormSection,
  Icon,
  ListRow,
  Menu,
  Modal,
  PageHeader,
  type MenuAction,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { PersonDot } from '../../../shared/person';
import { useBackOr } from '../../../shared/back-or';
import { money, useMask } from '../../../shared/mask';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { NameWithArt } from '../name-art';
import { planPath, salaryPaths, savingPaths, togetherPaths } from '../paths';
import { useTogetherRealtime } from '../together';
import { useMe, usePartner, useSavingRealtime, useSplits } from '../data';
import { trackSharedGoal, useSavingItems } from '../saving';
import { toDraft } from '../split-editor';
import { usePlanDraft } from '../plan-draft';
import { AchieveWatch, SavingAskSheet, SavingLoadError } from '../saving-parts';
import { AfterChoice } from './w-12a-saving-after';

// W-10 저금 항목 상세(20, ADR 0007). 머리(‹ 이름 ⋯) → 저금 한 카드(모은 금액 + 막대 + 목표 금액 한 줄, 나머지 ‘자세히 보기’, 2026-11-15)
// → 매달 카드(매달 금액 + 이번 달 줄) → (달성했는데 아직 고르지 않았으면) 달성 뒤 질문 → 저금 내역 → 정보.
// ⋯ = 이름 바꾸기, 지우기(묻지 않고 휴지통 + 되돌리기). 남의 몫 저금은 보기만(2026-11-30 줄 주인). 그만 모은 항목은 기록만.
// 합쳐서 모드는 주인이 있는 저금도 두 사람 모두 고침(2026-11-12 D1). 보기만·그만 모음·해제 대기 안내는 머리 아래 회색 한 줄(S7-08·S7-09),
// 해제 대기 중 고치기 버튼은 비활성. 모은 금액을 누르면 저금 내역으로(S7-10). 상대 변경은 Realtime(S7-02)
export function W10SavingItem() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = useSavingItems();
  const { masked } = useMask();
  // 2026-12-04 사용자 결정 “항목 지우기 버튼도 제거하고 그 자리에 상세 보기”: W-01 줄 시트에 있던 ‘그만 모으기’가 여기로
  const [stop, setStop] = useState<string | null>(null);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창(휴지통으로 가니 되살릴 수 있다고 알려 줌)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody });
  // 2026-12-04 ‘상세는 추가 화면처럼’: 매달 금액을 이 화면에서 바로 고친다(W-10a와 같은 저장 길)
  const meQ = useMe();
  const partnerQ = usePartner();
  const splits = useSplits();
  // 저금 카드 ‘자세히 보기’(기한, 월 필요액, 예상, 남은 금액). 처음엔 접힘(2026-11-15 3차 검토)
  const [more, setMore] = useState(false);
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const templateId = (state as { templateId?: string } | null)?.templateId;
  // 고치던 템플릿의 초안(2026-12-16): 열려 있으면 ‘이 템플릿에서 빼기’를 초안에 담는다
  const plan = usePlanDraft();
  const onDraft = !!templateId && plan.splitId === templateId;
  const returnTo = templateId
    ? salaryPaths.planOf(encodeURIComponent(templateId))
    : salaryPaths.plan;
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
  const split = (splits.data ?? []).find((x) => x.owner_user_id === null);
  const stored: SplitLineDraft[] | null = split ? toDraft(split.split_line) : null;
  const nextLines = (v: number): SplitLineDraft[] => {
    const base = stored ?? [];
    return base.some((l) => l.kind === 'saving' && l.goalId === g.id)
      ? base.map((l) => (l.kind === 'saving' && l.goalId === g.id ? { ...l, amount: v } : l))
      : [...base, { kind: 'saving', goalId: g.id, amount: v }];
  };
  const income = (meQ.data?.monthly_income ?? 0) + (partnerQ.data?.monthly_income ?? 0);
  const left = leftover(income, nextLines(i.monthly));
  const leftAfter = leftover(income, nextLines(i.monthly));
  const monthlyOver = leftAfter < 0;
  /** 매달 금액 저장(save_split), W-10a와 같은 길. 2026-12-04: 값 수정은 되돌리기 없이 그냥 저장 */
  const sendMonthly = async (v: number) => {
    if (!stored || v === i.monthly) return;
    const write = async (lines: SplitLineDraft[]) => {
      await saveSplit(lines);
      await refresh();
    };
    // 늘려서 월급을 넘으면 저장하지 않음(06 3-3, core planInputCheck)
    const check = planInputCheck({
      left0: leftover(income, nextLines(0)),
      before: i.monthly,
      after: v,
    });
    if (check.blocked) return;
    try {
      await write(nextLines(v));
      track('saving_monthly_changed', {
        monthly_band: amountBand(v),
        direction: v > i.monthly ? 'up' : 'down',
      });
      toast(copy.monthlyChanged);
    } catch {
      toast(copy.saveFailed);
    }
  };

  // v2.2 ⋯: 모은 금액 바로잡기, 쓸 곳 메모(같이 모으기 시작하기는 2026-11-30 없앰)
  // 2026-12-16 사용자 결정: 칩 이름(목돈·적금 …)으로 만든 항목은 이름을 바꾸지 않는다. ‘직접 정하기’ 이름만
  const renamable = !closed && !savingKindByName(g.name, copy.chipNames);
  const actions: MenuAction[] = [
    ...(renamable
      ? [{ label: copy.rename, onSelect: () => nav(savingPaths.edit(id, 'name'), { state }) }]
      : []),
    // 2026-12-03 사용자 결정: 저축·투자에도 메모 한 줄
    ...(closed
      ? []
      : [{ label: copy.foldMemo, onSelect: () => nav(savingPaths.edit(id, 'memo'), { state }) }]),
    { label: copy.menuAdjust, onSelect: () => nav(`${togetherPaths.adjust(id)}/1`) },
    ...(closed
      ? []
      : [
          {
            label: copy.menuNotes,
            onSelect: () => nav(togetherPaths.notes(id)),
          },
        ]),
    // 2026-12-16 사용자 결정 “템플릿별로 다르게 지정할 수 있게”: 저축·투자 줄은 템플릿마다 따로다.
    // 고치던 템플릿의 초안이 열려 있으면 ‘이 템플릿에서 빼기’(항목·모은 금액은 그대로, 다른 템플릿 줄도 남는다).
    // 항목 자체를 닫는 ‘그만 모으기’는 그대로 아래에
    ...(i.lineId && !closed && onDraft
      ? [
          {
            label: copy.menuOffTemplate,
            onSelect: () => {
              plan.remove(i.lineId ?? '');
              nav(returnTo, { state: { enter: 'back' } });
            },
          },
        ]
      : []),
    ...(i.lineId && !closed
      ? [{ label: copy.menuStop, onSelect: () => setStop(i.lineId ?? null) }]
      : []),
  ];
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
        const destination = !templateId && split ? salaryPaths.planOf(split.id) : returnTo;
        nav(destination, { replace: true });
        return refresh();
      })
      .catch(() => toast(copy.loadFailed));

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
        onBack={back}
        action={i.canEdit ? <Menu label={copy.menu} actions={actions} /> : undefined}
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
                label={copy.formMonthlyQ}
                sheetTitle={copy.formMonthlyKeypad}
                closeLabel={copy.close}
                confirmLabel={copy.ok}
                value={i.monthly}
                onChange={(v) => void sendMonthly(v ?? 0)}
                quick={quickChips.monthly}
                invalid={monthlyOver}
                error={monthlyOver ? copy.overIncomeSpoken(m(-leftAfter)) : undefined}
              />
            </FormSection>
            <FormFolds>
              {showTarget && (
                <FormFold
                  label={copy.rowTarget}
                  value={i.target !== null ? m(i.target) : undefined}
                  placeholder={copy.rowSet}
                  onClick={() =>
                    nav(
                      i.target === null
                        ? `${savingPaths.edit(id, 'amount')}?first=1`
                        : savingPaths.edit(id, 'amount'),
                      { state },
                    )
                  }
                />
              )}
              {showTarget && i.target !== null && i.state !== 'achieved' && (
                <FormFold
                  label={copy.rowDeadline}
                  value={i.deadline ? formatYm(i.deadline) : undefined}
                  placeholder={copy.rowSet}
                  onClick={() => nav(savingPaths.edit(id, 'deadline'), { state })}
                />
              )}
              {/* 2026-12-04 사용자 결정 “이미 모은 금액은 왜 없어 여기?” + “모은 금액이라고 하면 다른 곳이랑 명칭이 달라지잖아”:
                  저축·투자 추가(W-11)와 같은 이름 ‘이미 모은 금액’으로, 값은 만들 때 넣은 그 금액(`start_saved`).
                  그 뒤로 달라진 금액은 바로잡기(W-10b)로 맞추므로 누르면 그 화면으로 간다(2026-11-09 ‘만들 때만 한 번’) */}
              <FormFold
                label={copy.foldStart}
                value={m(g.start_saved ?? 0)}
                onClick={() => nav(`${togetherPaths.adjust(id)}/1`)}
              />
              <FormFold
                label={copy.foldMemo}
                value={g.memo || undefined}
                placeholder={copy.foldWrite}
                onClick={() => nav(savingPaths.edit(id, 'memo'), { state })}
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
        {removeAsk.modal}
        {/* 그만 모으기(2026-12-04 W-01 줄 시트에서 옮겨 옴): 월급 계획 줄만 빼고 모은 내역은 남김 */}
        {stop && (
          <Modal
            title={copy.stopQ(g.name)}
            body={copy.afterStopSub}
            confirmLabel={copy.afterStop}
            cancelLabel={copy.cancel}
            tone="danger"
            onCancel={() => setStop(null)}
            onConfirm={() =>
              void deleteSplitLine(stop)
                .then(refresh)
                .then(() => {
                  setStop(null);
                  toast(copy.stoppedToast);
                })
                .catch(() => toast(copy.loadFailed))
            }
          />
        )}
      </div>
    </div>
  );
  return <MainFrame sub="detail" current="salary" columns={[body]} />;
}
