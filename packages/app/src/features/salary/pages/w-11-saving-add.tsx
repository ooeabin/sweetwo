import { addSavingItem, qk, SavingItemBlocked, saveSplit } from '@sweetwo/api';
import {
  activePlanTemplate,
  amountBand,
  defaultDeadline,
  formatYm,
  leftover,
  planInputCheck,
  quickChips,
  SAVING_ART,
  savingKinds,
  savingKindByName,
  savingItemInput,
  savingEta,
  savingLate,
  savingNeed,
  thisMonth,
  ymToDate,
  ownerChoiceShown,
  type LineOwnerSide,
  type SavingChip,
  type YearMonth,
} from '@sweetwo/core';
import {
  AmountInput,
  BottomSheet,
  Button,
  Chip,
  FormAmount,
  FormFold,
  FormFolds,
  FormQuestion,
  FormScreen,
  FormSection,
  IconButton,
  Illustration,
  QuestionSkeleton,
  YearMonthField,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { usePlanDraft } from '../plan-draft';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { money, useMask } from '../../../shared/mask';
import { copy } from '../copy';
import { useMe, usePartner, useSpace, useSplits } from '../data';
import { salaryPaths } from '../paths';
import { NameSheet } from '../name-sheet';
import { EMPTY_DRAFT, readDraft, type SavingDraft, writeDraft } from '../saving-draft';
import { formHero, savingFormReady } from '../form-logic';
import { MemoSheet, OwnerChoice, PlanLeftHint } from '../receipt-parts';
import { trackSharedGoal, useSavingItems } from '../saving';

// W-11 저금 항목 추가(20, ADR 0007, 2026-11-23 한 화면 입력 FormScreen). 예전 W-11a~e 단계(이름 → 매달 → 자동 → 목표 금액 → 기한)를 한 화면으로:
// 맨 위 요약 문장(고르는 대로 바뀜) + “무엇을 모아요?” 칩 + “매달 얼마씩?” + “어떻게 챙겨요?” 구간 + 접힌 선택 줄(목표 금액, 기한, 이미 모은 금액) + 아래 “추가하기”.
// 저장 = add_saving_item(내 월급 계획, 합쳐서면 공동 저금 묶음 맨 아래 + 이번 사이클 체크리스트) → W-01 저축·투자 묶음(새 줄 강조).
// 입력값은 기기에 두고 다시 열면 이어서(20 W-11). 월급 계획이 없거나 해제 대기 중이면 추가할 수 없음.
// 이미 모은 금액은 만들 때만 넣는 시작값. 목표 금액보다 적어야 함. 기한은 목표 금액이 있을 때만.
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
type Fold = 'target' | 'deadline' | 'start' | 'memo';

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
  // 입력한 게 있는지(✕·‹로 나갈 때 묻는 기준)
  const dirty =
    draft.name.trim() !== '' ||
    draft.monthly !== null ||
    draft.target !== null ||
    draft.hasStart ||
    draft.memo.trim() !== '' ||
    draft.custom;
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
  const savingChip = savingKindByName(draft.name, copy.chipNames);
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
  const ownerId =
    !showOwner || who === 'together'
      ? null
      : who === 'me'
        ? me.data.id
        : (partner.data?.id ?? null);

  const save = async (d: Draft) => {
    if (saving) return;
    const input = savingItemInput().safeParse({
      name: d.name,
      monthly: d.monthly ?? 0,
      target: d.target,
      deadline: d.target !== null ? (d.deadline?.slice(0, 7) ?? null) : null,
      start: d.hasStart ? (d.start ?? 0) : 0,
    });
    if (!input.success) return;
    // 2026-12-16 사용자 결정: 이미 있는 저축·투자와 같은 이름은 막는다(지출 줄과 같은 규칙).
    // 저축·투자 항목은 공간 전체 하나라, 같은 이름을 또 만들면 ‘비상금’이 둘이 되고 모은 금액이 갈라진다.
    // 초안에 담아 둔(아직 만들지 않은) 줄도 같이 본다
    const taken = [
      ...(items.ready ? items.live.map((i) => i.goal.name) : []),
      ...plan.lines.map((l) => l.newGoal?.name ?? '').filter(Boolean),
    ];
    if (taken.includes(input.data.name)) return toast(copy.duplicateName);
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
          newGoal: {
            name: v.name,
            target: v.target,
            deadline: v.deadline ? ymToDate(v.deadline) : null,
            start: v.start,
            owner: ownerId,
            ...(d.memo.trim() ? { memo: d.memo.trim() } : {}),
          },
        });
        track('saving_item_created', {
          entry,
          monthly_band: amountBand(v.monthly),
          has_target: v.target !== null,
          has_deadline: v.deadline !== null,
          has_start: v.start > 0,
          ...(v.target !== null ? { target_band: amountBand(v.target) } : {}),
        });
        writeDraft(null);
        // 돌아가서 새 줄을 잠깐 강조(아직 항목이 없어 `?new=`(저금 항목 id) 대신 초안 key로)
        nav(`${salaryPaths.planOf(splitId)}#saving`, { replace: true, state: { freshKey: key } });
        return;
      }
      const id = await addSavingItem({
        name: v.name,
        monthly: v.monthly,
        target: v.target,
        deadline: v.deadline ? ymToDate(v.deadline) : null,
        start: v.start,
        owner: ownerId,
        memo: d.memo.trim() || undefined,
        // 저축·투자 줄은 템플릿마다 따로(2026-12-16): 고치던 템플릿에만 줄이 생긴다
        split: splitId,
      });
      track('saving_item_created', {
        entry,
        monthly_band: amountBand(v.monthly),
        has_target: v.target !== null,
        has_deadline: v.deadline !== null,
        has_start: v.start > 0,
        ...(v.target !== null ? { target_band: amountBand(v.target) } : {}),
      });
      // 같이 쓰는 저금(연결, 32 4-6, 2026-11-12 S7-16)
      trackSharedGoal({ joined: space.data?.couple_state === 'connected' });
      writeDraft(null);
      await Promise.all(
        [qk.goals, qk.splits, ['pay_checklist'], qk.goalSaved].map((k) =>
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
  const taken = new Set(
    items.ready
      ? items.live.filter((x) => x.state === 'saving').map((x) => x.goal.name.trim())
      : [],
  );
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
  const start = draft.hasStart ? (draft.start ?? 0) : 0;
  const ym = (draft.deadline?.slice(0, 7) as YearMonth | undefined) ?? defaultDeadline();
  // 매달 금액이 월급을 넘으면 ‘추가하기’를 막음(06 3-3, 2026-11-26 사용자 결정, 새 줄이라 바꾸기 전 0원, 0원은 추가 가능)
  const over = planInputCheck({ left0: left, before: 0, after: monthly });
  const ready =
    savingFormReady(name, monthly) &&
    !over.blocked &&
    !(draft.target !== null && start >= draft.target);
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
        // (고른 이름은 바로 아래 질문 문장에 그대로 나오고, 바꾸려면 ‹로 1단계로 간다)
        step={{ index: atPick ? 1 : 2, total: 2 }}
        primary={atPick ? undefined : { label: copy.addDone, disabled: !ready, loading: saving }}
        onSubmit={() => void save(draft)}
      >
        {atPick ? (
          // 1단계: 주제 밑줄 탭 + 그 주제 칩(2026-12-02 사용자 결정 ‘주제 탭 + 그림 칩’).
          // 고르면 바로 2단계(한 개 고르기라 확정 버튼 없음)
          <FormSection
            title={copy.formNameQ}
            /* 2026-12-02 사용자 결정: ‘직접 정하기’는 질문 줄 오른쪽 끝(작은 테두리 버튼),
               누르면 이름 시트 → 바로 2단계. 칩 틈에 섞여 있어 모양도 자리도 애매하던 것을 옮김 */
            aside={
              <Button variant="outline" size="sm" onClick={() => setNameSheet(true)}>
                {copy.savingEmptyCustom}
              </Button>
            }
          >
            <div className="hg-form__chips" role="group" aria-label={copy.addNameChips}>
              {chips.map((c) => (
                <Chip
                  key={c}
                  small
                  selected={picked === c}
                  onClick={() => {
                    setDraft({ ...draft, custom: false, name: copy.chipNames[c] });
                    setAtPick(false);
                  }}
                >
                  {/* 그림 파일이 없으면 Illustration이 null이라 자리째 없어짐 */}
                  <Illustration name={SAVING_ART[c]} className="hg-chip__art" />
                  {copy.chipNames[c]}
                </Chip>
              ))}
            </div>
          </FormSection>
        ) : (
          <>
            {/* 2단계에 이름 칸을 두지 않는다(2026-12-02): 고른 이름은 위에 쌓인 줄로 보이고,
                바꾸려면 그 줄 → 1단계 → ‘직접 정하기’ 시트(이름이 두 군데 보이지 않게) */}
            <FormSection
              // 2026-12-16 사용자 결정 “매달 얼마씩? 제거하고 그 자리에 ~을 매달 얼마씩 모을까요?
              // 들어가게 하자 지금 말이 겹침” + “연금 앞에 해당하는 이모지”: 큰 히어로 문장을 없애고
              // 같은 글을 질문 줄로 내렸다. 이름 앞에는 W-01 줄과 같은 칩 그림
              title={
                <FormQuestion
                  art={
                    savingChip ? (
                      <Illustration name={SAVING_ART[savingChip]} className="hg-form__qart" />
                    ) : undefined
                  }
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
                label={copy.formMonthlyQ}
                sheetTitle={copy.formMonthlyKeypad}
                closeLabel={copy.close}
                confirmLabel={copy.ok}
                value={monthly}
                onChange={(x) => setDraft({ ...draft, monthly: x })}
                // 2026-12-07 사용자 결정: 매달 모을 금액 0원 불가
                allowZero={false}
                // 2026-12-02 사용자 결정: 누를 때마다 더함(예전 ‘그 금액으로 바꾸기’)
                quick={quickChips.monthly}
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
              <FormFold
                label={copy.foldTarget}
                value={draft.target !== null ? shown(draft.target) : undefined}
                placeholder={copy.foldPick}
                onClick={() => setFold('target')}
              />
              {draft.target !== null && (
                <FormFold
                  label={copy.foldDeadline}
                  value={draft.deadline ? formatYm(ym) : undefined}
                  placeholder={copy.foldPick}
                  onClick={() => setFold('deadline')}
                />
              )}
              <FormFold
                label={copy.foldStart}
                value={shown(start)}
                placeholder={copy.foldPick}
                onClick={() => setFold('start')}
              />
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
          onClose={() => setNameSheet(false)}
          // 2026-12-09 사용자 결정: 종류 칩 이름과 완전히 같은 이름은 “이미 있는 항목이에요”로 막음(칩에서 고르게)
          blocked={(v) => (savingKindByName(v, copy.chipNames) ? copy.nameIsKindChip : undefined)}
          onConfirm={(v) => {
            setDraft({ ...draft, custom: true, name: v });
            setNameSheet(false);
            setAtPick(false);
          }}
        />
      )}
      {fold === 'target' && (
        <AmountSheet
          title={copy.foldTarget}
          help={copy.foldTargetHelp}
          value={draft.target}
          clearLabel={draft.target !== null ? copy.foldClear(copy.foldTarget) : undefined}
          error={(v) => (v !== null && start > 0 && start >= v ? copy.addStartOver : undefined)}
          onClose={closeFold}
          onDone={(v) =>
            setDraft({
              ...draft,
              target: v && v > 0 ? v : null,
              deadline: v && v > 0 ? draft.deadline : null,
            })
          }
        />
      )}
      {fold === 'start' && (
        <AmountSheet
          title={copy.foldStart}
          help={copy.foldStartHelp}
          value={draft.hasStart ? (draft.start ?? 0) : 0}
          allowZero
          error={(v) =>
            v !== null && draft.target !== null && v >= draft.target ? copy.addStartOver : undefined
          }
          onClose={closeFold}
          onDone={(v) =>
            setDraft({ ...draft, hasStart: !!v && v > 0, start: v && v > 0 ? v : null })
          }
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
      {fold === 'deadline' && draft.target !== null && (
        <DeadlineSheet
          initial={ym}
          has={draft.deadline !== null}
          target={draft.target}
          saved={start}
          monthly={monthly ?? 0}
          together={space.data.couple_state === 'connected'}
          onClose={closeFold}
          onDone={(x) => setDraft({ ...draft, deadline: x })}
        />
      )}
    </>
  );
}

/** 금액 시트(목표 금액, 이미 모은 금액): 기존 키패드 + ‘확인’ + 값이 있으면 ‘… 지우기’ */
function AmountSheet({
  title,
  help,
  value,
  allowZero,
  clearLabel,
  error,
  onClose,
  onDone,
}: {
  title: string;
  /** 그 칸이 무엇인지 한 줄(2026-12-03 사용자 결정: 목표 금액·이미 모은 금액처럼 이름만으로는 모를 때만) */
  help?: string;
  value: number | null;
  allowZero?: boolean;
  clearLabel?: string;
  error: (v: number | null) => string | undefined;
  onClose: () => void;
  onDone: (v: number | null) => void;
}) {
  const [v, setV] = useState<number | null>(value);
  const err = error(v);
  return (
    <BottomSheet
      title={title}
      closeLabel={copy.close}
      onClose={onClose}
      actions={
        <>
          <Button
            variant="primary"
            block
            disabled={!!err || v === null}
            onClick={() => {
              onDone(v);
              onClose();
            }}
          >
            {copy.ok}
          </Button>
          {clearLabel && (
            <button
              type="button"
              className="hg-btn hg-btn--link"
              style={{ alignSelf: 'center' }}
              onClick={() => {
                onDone(null);
                onClose();
              }}
            >
              {clearLabel}
            </button>
          )}
        </>
      }
    >
      <AmountInput label={title} value={v} onChange={setV} allowZero={allowZero} />
      {help && !err && <p className="hg-help">{help}</p>}
      {err && (
        <p className="hg-help is-error" role="alert">
          {err}
        </p>
      )}
    </BottomSheet>
  );
}

/** 기한 시트: 연·월 휠(처음 값 1년 뒤) + 미리보기 “기한까지 매달 …이면 돼요”(늦으면 “지금 속도면 …에 다 모아요”) */
function DeadlineSheet({
  initial,
  has,
  target,
  saved,
  monthly,
  together,
  onClose,
  onDone,
}: {
  initial: YearMonth;
  has: boolean;
  target: number;
  saved: number;
  monthly: number;
  together: boolean;
  onClose: () => void;
  onDone: (v: string | null) => void;
}) {
  const [ym, setYm] = useState<YearMonth>(initial);
  const { masked } = useMask();
  const err = ym < thisMonth() ? copy.notBeforeThisMonth : undefined;
  const need = savingNeed({ target, saved, deadline: ym });
  const late = savingLate({ target, saved, deadline: ym }, monthly);
  const eta = savingEta({ target, saved }, monthly);
  const mm = (v: number) => money(v, masked);
  return (
    <BottomSheet
      title={copy.foldDeadline}
      closeLabel={copy.close}
      onClose={onClose}
      actions={
        <>
          <Button
            variant="primary"
            block
            disabled={!!err}
            onClick={() => {
              onDone(ym);
              onClose();
            }}
          >
            {copy.ok}
          </Button>
          {has && (
            <button
              type="button"
              className="hg-btn hg-btn--link"
              style={{ alignSelf: 'center' }}
              onClick={() => {
                onDone(null);
                onClose();
              }}
            >
              {copy.foldClear(copy.foldDeadline)}
            </button>
          )}
        </>
      }
    >
      <YearMonthField
        label={copy.foldDeadline}
        value={ym}
        onChange={(x) => x && setYm(x as YearMonth)}
        error={err}
      />
      {need !== null && (
        <p className="hg-help">
          {/* 같이 계열(합쳐서 + 연결)은 둘이 같이 모으는 금액(2026-11-14) */}
          {together
            ? copy.needPerMonthTogether(mm(need), monthly ? mm(monthly) : undefined)
            : copy.needPerMonth(mm(need), monthly ? mm(monthly) : undefined)}
          {late !== null && eta && (
            <>
              <br />
              {copy.etaAt(formatYm(eta))}
            </>
          )}
        </p>
      )}
    </BottomSheet>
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
