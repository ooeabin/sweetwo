import {
  addSavingItem,
  qk,
  SavingItemBlocked,
  saveSplit,
  saveTemplateLines,
} from '@sweetwo/api';
import {
  activePlanTemplate,
  amountBand,
  leftover,
  planInputCheck,
  quickChips,
  SAVING_ART,
  savingKinds,
  savingKindByName,
  savingItemInput,
  lineShares,
  ownerChoiceShown,
  sharesToSave,
  pickArtOf,
  type LineOwnerSide,
  type SavingChip,
} from '@sweetwo/core';
import {
  Chip,
  FormAmount,
  FormFold,
  FormFolds,
  FormQuestion,
  FormScreen,
  FormSection,
  FormStep,
  IconButton,
  Illustration,
  QuestionSkeleton,
  Sentences,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toDraft, toSave, usePlanDraft } from '../plan-draft';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { money, useMask } from '../../../shared/mask';
import { copy, savingLineArt } from '../copy';
import { useMe, usePartner, useSpace, useSplits } from '../data';
import { salaryPaths } from '../paths';
import { NameSheet } from '../name-sheet';
import { EMPTY_DRAFT, readDraft, type SavingDraft, writeDraft } from '../saving-draft';
import { formHero, savingFormReady } from '../form-logic';
import { MemoSheet, OwnerChoice, PlanLeftHint } from '../receipt-parts';
import { trackSharedGoal, useSavingItems } from '../saving';

// W-11 저금 항목 추가(20, ADR 0007, 2026-11-23 한 화면 입력 FormScreen).
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 1단계 종류 칩 + 2단계 “매달 얼마씩 모을까요?” + 누구 몫 + 메모뿐이다
// (목표 금액·기한·이미 모은 금액 칸과 그 시트는 없앴다).
// 저장 = add_saving_item(내 월급 계획, 합쳐서면 공동 저금 묶음 맨 아래 + 이번 사이클 체크리스트) → W-01 저축·투자 묶음(새 줄 강조).
// 입력값은 기기에 두고 다시 열면 이어서(20 W-11). 월급 계획이 없거나 해제 대기 중이면 추가할 수 없음.
// 들어온 곳(32 saving_item_created entry, 2026-11-12 S7-16): home·salary = 첫 저금 빈 줄(홈·W-02), salary_row = W-02 저금 묶음
// ‘+ 저금 추가’ 줄, salary_wide = W-02 넓은 창 제목 줄 버튼, split = W-01, list = W-13, add_menu = 홈 ‘추가’ 메뉴,
// palette = 검색 ‘바로 하기’, shortcut = Ctrl(⌘)+N, 그 밖 direct.
// onboarding(O-60 ‘첫 저금 만들기’, 2026-11-13)은 2026-12-07 ADR 0013으로 없앰: 온보딩에서 저축·투자를 만들지 않는다
const ENTRIES = [
  'home',
  'salary',
  'salary_row',
  'salary_wide',
  'split',
  'palette',
  'list',
  'add_menu',
  'shortcut',
  'next',
] as const;
type Entry = (typeof ENTRIES)[number] | 'direct';
type Draft = SavingDraft;
type Fold = 'memo';

export function W11SavingAdd() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const me = useMe();
  const space = useSpace();
  const partner = usePartner();
  const splits = useSplits();
  const items = useSavingItems();
  const [draft, setDraftState] = useState<Draft>(readDraft);
  const [saving, setSaving] = useState(false);
  // 2026-12-02 사용자 결정 ‘스테퍼’: 1단계는 ‘무엇을 모을까요?’만(그림 타일 격자), 2단계가 나머지.
  // 선택지가 35개라 한 화면 안 칩으로는 다른 질문이 한참 밀렸고, 항목마다 그림이 붙으면 더 그렇다.
  //
  // 늘 1단계부터 연다(2026-12-02 사용자 제보: ‘저축·투자 추가’를 눌렀는데 2/2가 떴음).
  // 초안(readDraft)은 localStorage에 남아 있어 예전에 만지던 이름이 그대로 복원되는데,
  // 그걸로 단계를 정하면 ‘추가’를 눌러도 2단계부터 보인다. 이미 고른 항목은 타일이 선택 상태라
  // 어디까지 했는지 보이고, 그 타일을 다시 누르면 2단계로 간다(초안의 금액 등은 그대로)
  const [atPick, setAtPick] = useState(true);
  const [fold, setFold] = useState<Fold | null>(null);
  // ‘직접 정하기’ 이름 시트(2026-12-02)
  const [nameSheet, setNameSheet] = useState(false);
  // 머리 ✕·‹ 그만두기 확인(2026-12-02 사용자 결정: 입력한 게 있을 때만, 2026-12-04 공통 훅 useLeaveConfirm)
  // 고치던 템플릿의 초안(열려 있으면 새 항목도 초안에 담는다, 2026-12-16)
  const plan = usePlanDraft();
  // 머리 ✕·‹ 그만두기 확인(2026-12-16 사용자 결정, 공통 훅 useLeaveConfirm)
  const leaveAsk = useLeaveConfirm();
  // 누구 몫(20 ‘월급 탭 v3’ 줄 주인 1번): 처음 값 본인(2026-12-16), 연결된 두 사람만 고름. 숨기면 ‘같이’
  const [who, setWho] = useState<LineOwnerSide>('me');
  const { masked } = useMask();
  const setDraft = (d: Draft) => {
    setDraftState(d);
    writeDraft(d);
  };
  const entry: Entry = (ENTRIES as readonly string[]).includes(params.get('from') ?? '')
    ? (params.get('from') as Entry)
    : 'direct';
  // 첫 저금 흐름(O-60 뒤) 이어하기와 ‹ = O-60으로 돌아가는 길은 2026-12-07 ADR 0013으로 없앰
  const back = useBackOr(salaryPaths.checklist);
  const quitNow = () => {
    writeDraft(null);
    back();
  };
  // 입력한 게 있는지(✕·‹로 나갈 때 묻는 기준).
  // 2026-12-28 사용자 제보 “아무것도 수정 안 했는데 컨펌이 뜸”: 1단계에서 **칩으로 고른 이름**은 입력이 아니다
  // (뒤로 가는 것이 곧 그 선택을 무르는 일이라 물을 게 없다). 직접 친 이름·금액·메모만 입력으로 본다
  const dirty =
    (draft.custom && draft.name.trim() !== '') ||
    draft.monthly !== null ||
    draft.memo.trim() !== '';
  // ‹(머리 뒤로)는 한 겹씩: 2단계 → 1단계 → 화면 닫기.
  // 2026-12-16 사용자 결정 “추가하기 화면에서 뭔가 입력하고 뒤로가기 누르면 컨펌창 뜨기, 컨펌하고
  // 뒤로가면 데이터 초기화”(같은 날 ‘안 묻기’ 결정을 되돌림): 화면을 닫는 겹에서 입력한 게 있으면 묻고,
  // ‘그만둘게요’면 기기에 둔 입력(writeDraft)까지 지우고 닫는다(확인창 기준 ②)
  /** 쓰던 입력을 버리고 1단계로(2026-12-16 “컨펌하고 뒤로가면 데이터 초기화”, 기기에 둔 입력도 지움) */
  const resetToPick = () => {
    setDraft(EMPTY_DRAFT);
    writeDraft(null);
    setAtPick(true);
  };
  // ‹(머리 뒤로)는 한 겹씩: 2단계 → 1단계 → 화면 닫기.
  // 2026-12-16 사용자 결정 “추가하기 화면에서 뭔가 입력하고 뒤로가기 누르면 컨펌창 뜨기, 컨펌하고
  // 뒤로가면 데이터 초기화” + “되살리라고 한 뒤로가기 확인창은 2/2에서 1/2로 가는 거임”:
  // **2단계 → 1단계**에서만 묻는다. 화면을 닫는 겹은 묻지 않는다
  const goBack = () => {
    if (!atPick) return leaveAsk.tryLeave(dirty, resetToPick);
    return quitNow();
  };
  // 고른 종류 칩(질문 문장 앞 그림. 직접 정한 이름은 그림이 없어 자리도 없다)
  // 직접 정하기 아이콘(2026-12-18 사용자 결정): 이름 시트에서 고른 것(직접 정한 이름만, 기기에 둔 값은 키 검사)
  const pickedArt = draft.custom ? pickArtOf('saving', draft.art) : undefined;
  if (!me.data || !space.data || !splits.data) return <QuestionSkeleton title={copy.formTitle} />;
  // 공동 월급 계획 하나(2026-11-30 ADR 0011). 템플릿이 없으면(첫 사용) 빈 계획으로 폼을 열고
  // 저장할 때 빈 템플릿을 먼저 만든다(2026-12-07 ADR 0013 결정 3, 예전 ‘그 자리에서 자동 생성’ useEnsureSplit은 없앰)
  const mine = splits.data.find((x) => x.owner_user_id === null);
  // 해제 대기 중이면 추가할 수 없음(20 W-11 예외): W-02로 + Toast(2026-11-12 S7-15). W-02가 회색 한 줄을 보여 줌.
  if (space.data.couple_state === 'unlink_pending') return <Blocked text={copy.addBlocked} />;
  // 지금 미계획 금액(보조, 0원 아래면 0원)
  const income = (me.data.monthly_income ?? 0) + (partner.data?.monthly_income ?? 0);
  // W-01·홈과 같은 core leftover
  const left = leftover(
    income,
    (mine?.split_line ?? []).map((l) => ({ amount: l.amount, kind: l.kind })),
  );

  const showOwner = ownerChoiceShown(space.data.couple_state) && !!partner.data;
  /**
   * ‘같이’면 금액 칸이 둘(내 몫·상대 몫, 2026-12-07 ADR 0013 · 20 ‘줄 주인’ 1b).
   * 2026-12-28 사용자 제보 “같이 선택했을 때 인풋이 둘로 나눠져야 하는데 그거 왜 없어짐?”: W-10 상세와 같은 모양으로 둔다
   */
  const starterId = space.data.created_by;
  const twoFields = showOwner && who === 'together';
  const shares = twoFields
    ? lineShares(
        { amount: draft.monthly ?? 0, starter_amount: draft.starter ?? null },
        { me: me.data.id, starterId },
      )
    : null;
  const setShare = (patch: { mine?: number; partner?: number }) => {
    const cur = { mine: shares?.mine ?? 0, partner: shares?.partner ?? 0, ...patch };
    const v = sharesToSave(cur, { me: me.data?.id ?? '', starterId });
    setDraft({ ...draft, monthly: v.amount, starter: v.starter });
  };
  const ownerId =
    !showOwner || who === 'together'
      ? null
      : who === 'me'
        ? me.data.id
        : (partner.data?.id ?? null);

  const save = async (d: Draft) => {
    if (saving) return;
    const input = savingItemInput().safeParse({ name: d.name, monthly: d.monthly ?? 0 });
    if (!input.success) return;
    // 2026-12-17 사용자 결정 “‘이미 있는 이름이에요’가 뜨는 일은 없어야 함. 저장이랑 상관없이
    // 목록에 있는 항목이면 추가 가능해야지”: 같은 이름 항목이 이미 있으면 **새로 만들지 않고 그 항목을
    // 이 템플릿에도 줄로 넣는다**(저축·투자 항목은 공간 전체 하나, 줄은 템플릿마다 따로, 20270206090000).
    // 같은 템플릿 안에 같은 이름이 또 들어가는 것만 막는다(그때만 Toast).
    const already = items.ready
      ? items.live.find((i) => i.state === 'saving' && i.goal.name.trim() === input.data.name)
      : undefined;
    if (taken.has(input.data.name)) return toast(copy.duplicateName);
    setSaving(true);
    try {
      const v = input.data;
      // 월급 계획 템플릿이 없으면 빈 활성 템플릿을 먼저 만든다(2026-12-07 ADR 0013 결정 3)
      const joints = splits.data?.filter((x) => x.owner_user_id === null) ?? [];
      const splitId = plan.splitId ?? activePlanTemplate(joints)?.id ?? (await saveSplit([]));
      // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 고치던 템플릿의 초안이 열려 있으면 항목을 바로 만들지 않고
      // **초안에 줄 하나로 담는다**. 실제 항목(goal)은 W-01 머리 ‘저장하기’에서 함께 만들어진다
      // (저축·투자 줄은 템플릿마다 따로라 만든 템플릿에만 들어간다, 20270206090000)
      if (plan.splitId && plan.splitId === splitId) {
        const key = plan.add({
          kind: 'saving',
          amount: v.monthly,
          // ‘같이’ 두 칸이면 시작한 사람 몫도 함께(2026-12-28, ADR 0013)
          ...(d.starter != null ? { starter: d.starter } : {}),
          // 이미 있는 항목이면 그 항목을 가리키는 줄만 더한다(누구 몫·메모는 그 항목 것을 그대로 씀)
          ...(already
            ? { goalId: already.goal.id }
            : {
                newGoal: {
                  name: v.name,
                  owner: ownerId,
                  ...(pickedArt ? { art: pickedArt } : {}),
                  ...(d.memo.trim() ? { memo: d.memo.trim() } : {}),
                },
              }),
        });
        track('saving_item_created', { entry, monthly_band: amountBand(v.monthly) });
        writeDraft(null);
        // 돌아가서 새 줄을 잠깐 강조(아직 항목이 없어 `?new=`(저금 항목 id) 대신 초안 key로)
        nav(`${salaryPaths.planOf(splitId)}#saving`, { replace: true, state: { freshKey: key } });
        return;
      }
      // 템플릿 초안을 열지 않고 들어온 길(홈·W-02 …)에서 이미 있는 항목을 고르면
      // 그 템플릿 줄 목록에 줄 하나만 더해 저장한다(2026-12-17 사용자 결정)
      if (already) {
        const target = joints.find((x) => x.id === splitId);
        if (target) {
          await saveTemplateLines(target.id, target.version, [
            ...target.split_line.map((l) => toSave(toDraft(l))),
            toSave({
              key: 'new',
              kind: 'saving',
              amount: v.monthly,
              goalId: already.goal.id,
              ...(d.starter != null ? { starter: d.starter } : {}),
            }),
          ]);
          track('saving_item_created', { entry, monthly_band: amountBand(v.monthly) });
          writeDraft(null);
          await Promise.all(
            [qk.goals, qk.splits, ['pay_checklist']].map((k) =>
              qc.invalidateQueries({ queryKey: k }),
            ),
          );
          toast(copy.added);
          nav(`${salaryPaths.planOf(splitId)}?${new URLSearchParams({ new: already.goal.id })}#saving`, {
            replace: true,
          });
          return;
        }
      }
      // ‘같이’ 두 칸(시작한 사람 몫이 정해진 줄)은 템플릿 줄로 저장한다
      // — `add_saving_item`은 사람별 몫을 받지 않는다(서버 함수는 그대로 두고 길만 나눔, 2026-12-28)
      if (d.starter != null) {
        const target = joints.find((x) => x.id === splitId);
        if (target) {
          await saveTemplateLines(target.id, target.version, [
            ...target.split_line.map((l) => toSave(toDraft(l))),
            toSave({
              key: 'new',
              kind: 'saving',
              amount: v.monthly,
              starter: d.starter,
              newGoal: {
                name: v.name,
                owner: ownerId,
                ...(pickedArt ? { art: pickedArt } : {}),
                ...(d.memo.trim() ? { memo: d.memo.trim() } : {}),
              },
            }),
          ]);
          track('saving_item_created', { entry, monthly_band: amountBand(v.monthly) });
          trackSharedGoal({ joined: space.data?.couple_state === 'connected' });
          writeDraft(null);
          await Promise.all(
            [qk.goals, qk.splits, ['pay_checklist']].map((k) =>
              qc.invalidateQueries({ queryKey: k }),
            ),
          );
          toast(copy.added);
          nav(`${salaryPaths.planOf(splitId)}#saving`, { replace: true });
          return;
        }
      }
      const id = await addSavingItem({
        name: v.name,
        monthly: v.monthly,
        owner: ownerId,
        memo: d.memo.trim() || undefined,
        art: pickedArt,
        // 저축·투자 줄은 템플릿마다 따로(2026-12-16): 고치던 템플릿에만 줄이 생긴다
        split: splitId,
      });
      track('saving_item_created', { entry, monthly_band: amountBand(v.monthly) });
      // 같이 쓰는 저금(연결, 32 4-6, 2026-11-12 S7-16)
      trackSharedGoal({ joined: space.data?.couple_state === 'connected' });
      writeDraft(null);
      await Promise.all(
        [qk.goals, qk.splits, ['pay_checklist']].map((k) =>
          qc.invalidateQueries({ queryKey: k }),
        ),
      );
      toast(copy.added);
      // 20 W-11 고친 점: 미합류면 초대(‘같이 모을까요?’ W-15는 2026-11-30 없앰). W-01이 시트로 물음
      const ask = space.data?.couple_state === 'not_joined' ? 'invite' : null;
      // 2026-11-18: 만든 뒤 W-01 월급 계획 템플릿의 저축·투자 묶음으로(새 줄 잠깐 강조 + Toast), 물음은 거기서
      const to = new URLSearchParams({ new: id });
      if (ask) to.set('ask', ask);
      // 2026-12-03 ADR 0012: 저금 줄은 이번 달 쓰는 템플릿에 생기므로 그 템플릿 영수증으로 바로
      // (`/salary/plan/current`를 거치면 넘기는 이동이 한 번 더라 화면이 한 번 더 깜빡인다). splitId = 방금 넣은 활성 템플릿
      nav(`${salaryPaths.planOf(splitId)}?${to}#saving`, { replace: true });
    } catch (e) {
      toast(
        e instanceof SavingItemBlocked && e.reason === 'unlink_pending'
          ? copy.addBlocked
          : e instanceof SavingItemBlocked && e.reason === 'duplicate_name'
            ? copy.duplicateName
            : copy.failed,
      );
    } finally {
      setSaving(false);
    }
  };

  // 이름 칩(19 ‘이름 칩 표’, 2026-12-09 종류 6개) + ‘직접 정하기’. 이미 모으는 중인 이름은 뺌(2026-11-23, W-12b와 같음)
  // 칩에서 뺄 이름 = **지금 고치는 템플릿에 들어 있는 저축·투자 줄**뿐이다(2026-12-17 사용자 결정
  // “항목 지웠을 때는 다시 보여야지 저장된 거랑 상관없이” + “다른 템플릿에서는 보이는 항목에 영향이 있으면 안 됨”).
  // 그래서 ① 초안에서 줄을 지우면 칩이 바로 돌아오고 ② 다른 템플릿에서 쓰는 항목은 여기 칩을 가리지 않는다.
  // (2026-12-17 제보 “적금 항목 이미 넣었는데 여전히 추가 칩에서 보인다”: 초안에만 담긴 줄도 같이 센다)
  const goalName = (id: string | null | undefined) =>
    (items.ready ? items.live.find((x) => x.goal.id === id)?.goal.name : undefined)?.trim() ?? '';
  const inThisTemplate = plan.splitId
    ? plan.lines
        .filter((l) => l.kind === 'saving')
        .map((l) => l.newGoal?.name?.trim() || goalName(l.goalId))
    : (activePlanTemplate(splits.data.filter((x) => x.owner_user_id === null))?.split_line ?? [])
        .filter((l) => l.kind === 'saving')
        .map((l) => goalName(l.goal_id));
  const taken = new Set(inThisTemplate.filter(Boolean));
  const free = (c: SavingChip) => !taken.has(copy.chipNames[c]);
  // 2026-12-02 사용자 결정: 1단계는 주제 묶음 없이 저축·투자 **종류** 칩 한 줄(core savingKinds).
  // 무엇을 위해 모으는지(여행·내 집 마련 …)는 이름 시트에서 직접 씀(2026-12-09: 그 이름은 공통 그림 하나)
  const chips = savingKinds().filter(free);
  const name = draft.name;
  // 이어 쓰기 판정(고른 칩 표시)은 같은 종류 칩 6개로(2026-12-09 칩 표 = 종류 6개)
  const allChips = savingKinds().map((c) => ({ key: c, name: copy.chipNames[c] }));
  const picked = draft.custom ? null : (allChips.find((c) => c.name === name)?.key ?? null);
  const monthly = draft.monthly;
  const unit = monthly !== null && monthly % 10_000 !== 0;
  // 2026-12-07 사용자 결정: 0원 불가. 터치 화면은 시트가 닫힌 뒤 칸 아래로 같은 말을 보임
  const zeroAmount = monthly === 0;
  // 매달 금액이 월급을 넘으면 ‘추가하기’를 막음(06 3-3, 2026-11-26 사용자 결정, 새 줄이라 바꾸기 전 0원, 0원은 추가 가능)
  const over = planInputCheck({ left0: left, before: 0, after: monthly });
  const ready = savingFormReady(name, monthly) && !over.blocked;
  const shown = (v: number) => money(v, masked);
  const closeFold = () => setFold(null);

  return (
    <>
      <FormScreen
        title={copy.formTitle}
        backLabel={copy.back}
        onBack={goBack}
        // 2026-12-16 사용자 결정 “2/2에서 입력된 금액이 있는 상태에서 x 버튼 눌리는 경우도 컨펌창 필요”
        action={
          <IconButton
            icon="x"
            label={sharedCopy.leaveLabel}
            ghost
            onClick={() => leaveAsk.tryLeave(dirty, quitNow)}
          />
        }
        // 2026-12-16 사용자 결정 “이 영역도 제거하자”: 1단계에서 답한 줄은 두지 않는다
        // (고른 이름은 바로 아래 질문 문장에 그대로 나오고, 바꾸려면 ‹로 1단계로 간다).
        // 2026-12-29 사용자 결정 ‘추가 화면 단계 표시’: 머리 아래 ‘1/2’ 줄(FormScreen step)도 없애고
        // 단계 글자는 질문 줄 오른쪽(FormSection aside, FormStep)에 둔다
        primary={atPick ? undefined : { label: copy.addDone, disabled: !ready, loading: saving }}
        onSubmit={() => void save(draft)}
      >
        {atPick ? (
          // 1단계: 주제 밑줄 탭 + 그 주제 칩(2026-12-02 사용자 결정 ‘주제 탭 + 그림 칩’).
          // 고르면 바로 2단계(한 개 고르기라 확정 버튼 없음)
          <FormSection
            title={copy.formNameQ}
            /* 2026-12-28 사용자 결정 “직접 정하기도 맨 마지막에 칩으로 보이게 하자, 아이콘은 없이 + 직접 정하기”:
               2026-12-02에 질문 줄 오른쪽으로 뺐던 작은 테두리 버튼을 칩 줄 맨 끝 칩으로 되돌렸다.
               그 자리에 2026-12-29부터 단계 글자 ‘1/2’ */
            aside={<FormStep index={1} total={2} />}
          >
            {/* 2026-12-17 사용자 결정 “항목을 모두 템플릿에 사용해서 직접 추가하는 것밖에 없을 때 문구” */}
            {chips.length === 0 && (
              <p className="hg-chipgroups__empty">
                <Sentences>{copy.savingChipsEmpty}</Sentences>
              </p>
            )}
            <div className="hg-form__chips" role="group" aria-label={copy.addNameChips}>
              {chips.map((c) => (
                <Chip
                  key={c}
                  small
                  selected={picked === c}
                  onClick={() => {
                    setDraft({ ...draft, custom: false, name: copy.chipNames[c], art: undefined });
                    setAtPick(false);
                  }}
                >
                  {/* 그림 파일이 없으면 Illustration이 null이라 자리째 없어짐 */}
                  <Illustration name={SAVING_ART[c]} className="hg-chip__art" />
                  {copy.chipNames[c]}
                </Chip>
              ))}
              {/* 맨 끝 ‘+ 직접 정하기’ 칩(그림 없음) → 이름 시트 → 바로 2단계 */}
              <Chip small selected={false} onClick={() => setNameSheet(true)}>
                {`+ ${copy.savingEmptyCustom}`}
              </Chip>
            </div>
          </FormSection>
        ) : (
          <>
            {/* 2단계에 이름 칸을 두지 않는다(2026-12-02): 고른 이름은 위에 쌓인 줄로 보이고,
                바꾸려면 그 줄 → 1단계 → ‘직접 정하기’ 시트(이름이 두 군데 보이지 않게) */}
            <FormSection
              // 2026-12-16 사용자 결정 “매달 얼마씩? 제거하고 그 자리에 ~을 매달 얼마씩 모을까요?
              // 들어가게 하자 지금 말이 겹침” + “연금 앞에 해당하는 이모지”: 큰 히어로 문장을 없애고
              // 같은 글을 질문 줄로 내렸다. 이름 앞에는 W-01 줄과 같은 칩 그림.
              // 2026-12-29 사용자 결정 ‘추가 화면 2단계’: 첫 줄(고른 이름)은 작게 회색(lead), 오른쪽 ‘2/2’,
              // 그 아래 묻는 말만 크게
              aside={<FormStep index={2} total={2} />}
              title={
                <FormQuestion
                  lead
                  art={(() => {
                    const key = savingLineArt(name, pickedArt);
                    return key ? <Illustration name={key} className="hg-form__qart" /> : undefined;
                  })()}
                  lines={formHero({
                    name,
                    // 2026-12-16 사용자 결정 “금액 달라지게 보이게 하지 말고 그냥 고정문구로”: 금액을 넣지 않는다
                    amount: null,
                    verb: copy.formVerbSave,
                    what: copy.formWhat,
                    money: shown,
                    // 2026-12-03 사용자 결정: 저축·투자는 “적금을 매달 얼마씩 모을까요?”(목적격 조사)
                    objectJosa: true,
                  })}
                />
              }
            >
              <FormAmount
                // ‘같이’면 내 몫·상대 몫 두 칸(W-01e·W-10과 같은 모양, 2026-12-28)
                label={twoFields ? (me.data?.nickname ?? copy.ownerMeFallback) : copy.formMonthlyQ}
                showLabel={twoFields}
                sheetTitle={copy.formMonthlyKeypad}
                closeLabel={copy.close}
                confirmLabel={copy.ok}
                value={twoFields ? (shares?.mine ?? null) : monthly}
                onChange={(x) =>
                  twoFields ? setShare({ mine: x ?? 0 }) : setDraft({ ...draft, monthly: x })
                }
                second={
                  twoFields
                    ? {
                        label: partner.data?.nickname || copy.partnerFallback,
                        value: shares?.partner ?? null,
                        onChange: (x) => setShare({ partner: x ?? 0 }),
                        allowZero: true,
                      }
                    : undefined
                }
                // 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가(‘같이’ 두 칸은 한쪽 0원 가능, 합만 0원 불가)
                allowZero={twoFields}
                // 2026-12-02 사용자 결정: 누를 때마다 더함(예전 ‘그 금액으로 바꾸기’). 두 칸일 때는 숨김
                quick={twoFields ? undefined : quickChips.monthly}
                invalid={unit || zeroAmount}
                // 2026-12-03 ‘공통 인풋 규칙’: 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내
                error={unit ? copy.tenThousandUnit : zeroAmount ? copy.zeroAmount : undefined}
                below={
                  <>
                    {monthly !== null && over.left < 0 ? (
                      // 월급을 넘으면 “월급보다 300,000원 많아요”(금액만 빨강) + ‘월급 고치기’ → W-01 월급 금액 시트(입력값은 기기에 남아 이어서).
                      // 예전 예외(첫 저축·투자 흐름 O-60 뒤는 문구만)는 2026-12-07 ADR 0013으로 없앰
                      <PlanLeftHint
                        left={over.left}
                        text={shown}
                        onFixIncome={() => nav(`${salaryPaths.plan}?income=1`)}
                      />
                    ) : (
                      left <= 0 && (
                        <p className="hg-help">
                          {copy.addMonthlyHelp(shown(Math.max(left, 0)), false)}
                        </p>
                      )
                    )}
                  </>
                }
              />
            </FormSection>
            {showOwner && (
              <FormSection title={copy.ownerQ}>
                <OwnerChoice
                  value={who}
                  onChange={setWho}
                  partnerName={partner.data?.nickname || copy.partnerFallback}
                  myName={me.data?.nickname || copy.ownerMeFallback}
                  title={false}
                />
              </FormSection>
            )}
            {/* 2026-12-02 ‘어떻게 챙겨요?’는 없앰: 자동 줄을 없애 저금 줄은 고를 게 없음(늘 확인 목록) */}
            <FormFolds>
              {/* 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 목표 금액·기한·이미 모은 금액 줄은 없앰 */}
              {/* 2026-12-03 사용자 결정: 항목마다 메모 한 줄 */}
              <FormFold
                label={copy.foldMemo}
                value={draft.memo || undefined}
                placeholder={copy.foldWrite}
                onClick={() => setFold('memo')}
              />
            </FormFolds>
          </>
        )}
        {leaveAsk.modal}
      </FormScreen>
      {nameSheet && (
        <NameSheet
          title={copy.formNameQ}
          placeholder={copy.nameExampleSaving}
          // 칩에 없는 이름(직접 정한 이름·이어하기)이면 그 이름을 채워서 엶
          initial={picked === null ? draft.name : ''}
          // 2026-12-18 ‘직접 정하기 아이콘’: 저축·투자 세트 12개(종류 칩 이름은 위 blocked가 막아 칩 그림 갈래 없음)
          artSet="saving"
          initialArt={picked === null ? pickedArt : undefined}
          onClose={() => setNameSheet(false)}
          // 2026-12-09 사용자 결정: 종류 칩 이름과 완전히 같은 이름은 “이미 있는 항목이에요”로 막음(칩에서 고르게).
          // 2026-12-17: 이 템플릿에 이미 있는 이름도 여기서 바로 막는다(칩은 숨어 있어 ‘직접 정하기’가 유일한 길이라,
          // 금액까지 넣은 뒤 Toast로 돌려보내지 않고 이름 칸에서 알려 준다)
          blocked={(v) =>
            taken.has(v.trim())
              ? copy.duplicateName
              : savingKindByName(v, copy.chipNames)
                ? copy.nameIsKindChip
                : undefined
          }
          onConfirm={(v, a) => {
            setDraft({ ...draft, custom: true, name: v, art: a });
            setNameSheet(false);
            setAtPick(false);
          }}
        />
      )}
      {fold === 'memo' && (
        <MemoSheet
          value={draft.memo}
          onClose={closeFold}
          onDone={(v) => {
            setDraft({ ...draft, memo: v });
            closeFold();
          }}
        />
      )}
    </>
  );
}

/** 추가할 수 없을 때 W-02로 옮기며 이유 Toast(다음 화면까지, S7-15) */
function Blocked({ text }: { text: string }) {
  const nav = useNavigate();
  useEffect(() => {
    toast(text);
    nav(salaryPaths.checklist, { replace: true });
  }, [text, nav]);
  return <QuestionSkeleton />;
}
