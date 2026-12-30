import { qk, saveSplit, updateGoal, updateIfUnchanged, type Goal } from '@sweetwo/api';
import {
  amountBand,
  conflictDecision,
  leftover,
  planInputCheck,
  type SplitLineDraft,
} from '@sweetwo/core';
import {
  ConflictChoice,
  FormAmount,
  FormScreen,
  FormSection,
  QuestionSkeleton,
  ShortText,
} from '@sweetwo/ui';
import { MEMO_MAX } from '../receipt-parts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { useLeaveConfirm } from '../../../shared/confirm';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { salaryPaths, savingPaths } from '../paths';
import { useMe, usePartner, useSplits } from '../data';
import { trackSharedGoal, useSavingItems } from '../saving';
import { speakMasked } from '../../../shared/masked-text';
import { SavingQuestionError } from '../saving-parts';
import { toDraft } from '../split-editor';
import { useBackOr } from '../../../shared/back-or';
import { backScreen } from '../../frame';

type Field = 'name' | 'monthly' | 'memo';
type Patch = Partial<Pick<Goal, 'name' | 'memo'>>;
class ConflictFound extends Error {
  constructor(readonly current: Goal) {
    super('conflict');
  }
}

// W-10a 저금 항목 고치기(20): 이름, 매달 금액, 메모 한 줄. 저장 = 바로 반영 + Toast(값 수정은 묻지 않음).
// 2026-12-30 승인 시안: 질문 화면 대신 설정 ‘내 월 수입’과 같은 한 화면 입력(FormScreen 머리 ‹ + “매달 모을 금액”/“이름”/“메모”,
// 묶음 제목이 질문, 금액은 오른쪽 작은 글자로 미계획 금액, 바꾼 게 없으면 ‘저장하기’ 꺼짐)
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 목표 금액·기한 칸과 ‘목표 금액을 새로 정할게요’(W-12a)는 없앴다.
// 매달 금액(2026-11-09 round 3, W-10 ‘바꾸기’): 그 항목이 있는 월급 계획의 이 줄만 바꿔 save_split(W-01 저장과 같음).
// 파트너가 1분 안에 같은 칸을 바꿨으면 충돌 선택(ConflictChoice, 30 동기화 2장). 비교 기준은 이 화면을 열 때 값
export function W10aSavingEdit() {
  const { id = '', field = 'name' } = useParams();
  const me = useMe();
  const partnerQ = usePartner();
  const splits = useSplits();
  const { masked } = useMask();
  const [monthly, setMonthly] = useState<number | null | undefined>(undefined);
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면 그 저금 상세로(shared/back-or.ts)
  const goBack = useBackOr(savingPaths.item(id));
  const { state } = useLocation();
  const qc = useQueryClient();
  const d = useSavingItems();
  const live = d.ready ? d.byId(id)?.goal : undefined;
  // 열 때 값(충돌 비교 기준)
  const [opened, setOpened] = useState<{ field: string; goal: Goal } | null>(null);
  const [name, setName] = useState<string | undefined>(undefined);
  const [memo, setMemo] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const leaveAsk = useLeaveConfirm();
  // 충돌 선택(30 동기화 2장): ‘내 값’을 고르면 처음 보내려던 Toast 문장 그대로(2026-11-12 S7-11)
  const [conflict, setConflict] = useState<{ patch: Patch; current: Goal; text: string } | null>(
    null,
  );
  useEffect(() => {
    if (live && opened?.field !== field) setOpened({ field, goal: live });
  }, [live, opened, field]);
  const back = () => nav(savingPaths.item(id), backScreen(true, state));
  // 못 불러오면 오류 + 다시 시도(13 공통 상태 7번, 2026-11-12 S7-04)
  if (!d.ready && d.failed) return <SavingQuestionError onBack={goBack} onRetry={d.retry} />;
  if (!d.ready) return <QuestionSkeleton />;
  const g = (opened?.field === field ? opened.goal : undefined) ?? live;
  const f = field as Field;
  const item = d.byId(id);
  if (!g || !item || !['name', 'monthly', 'memo'].includes(f))
    return <Navigate to={salaryPaths.checklist} replace />;
  if (!item.canEdit || item.state === 'closed')
    return <Navigate to={savingPaths.item(id)} replace />;

  // 매달 금액: 공동 월급 계획의 이 줄만 바꾼 초안(2026-11-30 늘 공동)
  const split = (splits.data ?? []).find((x) => x.owner_user_id === null);
  const stored: SplitLineDraft[] | null = split ? toDraft(split.split_line) : null;
  const curMonthly = monthly === undefined ? item.monthly : monthly;
  const nextLines = (v: number): SplitLineDraft[] => {
    const base = stored ?? [];
    return base.some((l) => l.kind === 'saving' && l.goalId === g.id)
      ? base.map((l) => (l.kind === 'saving' && l.goalId === g.id ? { ...l, amount: v } : l))
      : [...base, { kind: 'saving', goalId: g.id, amount: v }];
  };
  const income = (me.data?.monthly_income ?? 0) + (partnerQ.data?.monthly_income ?? 0);
  // 매달 금액을 늘려 월급을 넘으면 ‘저장’을 막음(06 3-3, 2026-11-26 사용자 결정). 줄이는 변경은 넘쳐 있어도 막지 않음
  const over = planInputCheck({
    left0: leftover(income, nextLines(0)),
    before: item.monthly,
    after: curMonthly,
  });
  const leftAfter = over.left;
  const curName = name ?? g.name;
  const curMemo = memo ?? g.memo ?? '';
  const dirty = {
    name: curName !== g.name,
    monthly: curMonthly !== item.monthly,
    memo: curMemo !== (g.memo ?? ''),
  }[f];
  const refresh = () =>
    Promise.all(
      [qk.goals, qk.splits, ['pay_checklist']].map((k) => qc.invalidateQueries({ queryKey: k })),
    );

  /** 열 때 값이 그대로면 바꿈. force면 묻지 않고 덮음(‘내 값’ 고름) */
  const write = async (patch: Patch, force: boolean) => {
    if (force) return updateGoal(g.id, patch);
    const base: Patch = Object.fromEntries(Object.keys(patch).map((k) => [k, g[k as keyof Patch]]));
    const r = await updateIfUnchanged('goal', g.id, patch, base);
    if (r.ok) return;
    const dec = conflictDecision(r.current, patch, d.meId);
    if (dec === 'same') return;
    if (dec === 'choose') throw new ConflictFound(r.current as Goal);
    await updateGoal(g.id, patch);
  };
  const send = async (patch: Patch, text: string, force = false): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      await write(patch, force);
      setConflict(null);
      trackSharedGoal(d.ready ? d : null);
      // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
      toast(text);
      await refresh();
      return true;
    } catch (e) {
      if (e instanceof ConflictFound) {
        setConflict({ patch, current: e.current, text });
        return false;
      }
      // 2026-12-16: 같은 이름이 이미 있음(서버 트리거 goal_name_unique). 다시 시도해도 같으니 ‘다시 시도’ 없이 안내만
      if (e instanceof Error && e.message.includes('duplicate_name')) {
        toast(copy.duplicateName);
        return false;
      }
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void send(patch, text, force) });
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };
  /** 매달 금액 저장(save_split) */
  const sendMonthly = async (v: number): Promise<boolean> => {
    if (busy || !stored) return false;
    setBusy(true);
    const write = async (lines: SplitLineDraft[]) => {
      await saveSplit(lines);
      await refresh();
    };
    try {
      await write(nextLines(v));
      track('saving_monthly_changed', {
        monthly_band: amountBand(v),
        direction: v > item.monthly ? 'up' : 'down',
      });
      toast(copy.monthlyChanged);
      return true;
    } catch {
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void sendMonthly(v) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const changed =
    f === 'memo'
      ? curMemo.trim() !== (g.memo ?? '')
      : f === 'monthly'
        ? curMonthly !== null && curMonthly !== item.monthly
        : !!curName.trim() && curName.trim() !== g.name;
  const submit = async () => {
    if (f === 'monthly') {
      if (!changed || curMonthly === null) return back();
      if (await sendMonthly(curMonthly)) back();
      return;
    }
    if (!changed) return back();
    if (f === 'memo') {
      if (await send({ memo: curMemo.trim() || null }, copy.memoChanged)) back();
      return;
    }
    if (await send({ name: curName.trim() }, copy.nameChanged)) back();
  };
  const title =
    f === 'monthly'
      ? copy.editMonthlyTitle
      : f === 'memo'
        ? copy.editMemoTitle
        : copy.editNameTitle;
  const question = f === 'monthly' ? copy.addMonthlyQ : f === 'memo' ? copy.memoQ : copy.addNameQ;
  const help =
    f === 'monthly' ? (
      leftAfter >= 0 ? (
        speakMasked(copy.leftover(money(leftAfter, masked)))
      ) : (
        <>
          {copy.overIncome[0]}
          <span className="hg-over">{speakMasked(money(-leftAfter, masked))}</span>
          {copy.overIncome[1]}
        </>
      )
    ) : undefined;
  const show = (x: Goal) => (f === 'memo' ? (x.memo ?? '-') : x.name);
  const partner = d.partnerName;
  const current = f === 'memo' ? { memo: curMemo.trim() || null } : { name: curName.trim() };
  const conflictModal = conflict ? (
    <ConflictChoice
      title={copy.conflictQ}
      body={copy.conflictBody(partner)}
      mine={{ label: copy.conflictMine, value: show({ ...g, ...current }) }}
      theirs={{ label: copy.conflictTheirs(partner), value: show(conflict.current) }}
      busy={busy}
      onMine={() => void send(conflict.patch, conflict.text, true).then(() => back())}
      onTheirs={() => {
        setConflict(null);
        void refresh().then(back);
      }}
    />
  ) : null;
  return (
    <>
      <FormScreen
        title={title}
        onBack={() => leaveAsk.tryLeave(dirty, back)}
        primary={{
          label: copy.saveEdit,
          disabled:
            !changed ||
            (f === 'monthly' &&
              (curMonthly === null || curMonthly % 10_000 !== 0 || !stored || over.blocked)) ||
            (f === 'name' && !curName.trim()),
          loading: busy,
        }}
        onSubmit={() => void submit()}
      >
        <FormSection title={question} aside={help}>
          {f === 'monthly' && (
            <FormAmount
              label={question}
              sheetTitle={question}
              value={curMonthly}
              onChange={(v) => setMonthly(v)}
              // 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가
              // 2026-12-03 ‘공통 인풋 규칙’: 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내
              error={
                curMonthly !== null && curMonthly % 10_000 !== 0 ? copy.tenThousandUnit : undefined
              }
            />
          )}
          {f === 'monthly' && leftAfter < 0 && (
            // 월급을 넘으면 회색 글자 버튼 ‘월급 고치기’ → W-01 월급 금액 시트(3b)
            <button
              type="button"
              className="hg-btn hg-btn--link"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => nav(`${salaryPaths.plan}?income=1`)}
            >
              {copy.fixIncome}
            </button>
          )}
          {f === 'name' && (
            <ShortText
              label={question}
              value={curName}
              onChange={setName}
              max={20}
              error={curName.trim() ? undefined : copy.nameRequired}
            />
          )}
          {/* 2026-12-03 사용자 결정: 저축·투자에도 메모 한 줄(비우고 저장하면 지움) */}
          {f === 'memo' && (
            <ShortText
              label={question}
              value={curMemo}
              onChange={setMemo}
              max={MEMO_MAX}
              placeholder={copy.memoPlaceholder}
            />
          )}
        </FormSection>
      </FormScreen>
      {conflictModal}
      {leaveAsk.modal}
    </>
  );
}
