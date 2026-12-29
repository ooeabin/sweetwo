import { planInputCheck, quickChips, spendArtKey } from '@sweetwo/core';
import type { LineOwnerSide, PickArtKey } from '@sweetwo/core';
import {
  Chip,
  FormAmount,
  FormFold,
  FormFolds,
  FormQuestion,
  Illustration,
  FormScreen,
  FormSection,
  FormStep,
  IconButton,
} from '@sweetwo/ui';
import { useState } from 'react';
import { money } from '../../../shared/mask';
import { useLeaveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { copy, spendLineArt, spendLineArtOf } from '../copy';
import { formHero } from '../form-logic';
import { NameChipGroups } from '../../../shared/name-chips';
import { NameSheet } from '../name-sheet';
import { MemoSheet, OwnerChoice, PlanLeftHint } from '../receipt-parts';

/**
 * W-01e 지출 추가(20 W-01 5b, 2026-11-23 한 화면 입력 FormScreen): 예전 칩 목록 + 금액 시트를 한 화면으로.
 * “어떤 지출이에요?” 이름 칩(2026-11-27 ‘자주 쓰는 것’ + ‘더 보기’ 주제 묶음, + ‘직접 정하기’ → 이름 칸) / “매달 얼마씩?” 금액 / “어떻게 챙겨요?” 구간(월급날 확인, 자동으로 나가요, 확인 안 해요).
 * 화면은 W-01 안에서 열고(W-01 상태 그대로, 닫으면 같은 자리) 저장은 W-01 add가 맡음.
 */
export function W01eSpendAdd({
  taken,
  initial,
  left0,
  masked,
  busy,
  onBack,
  onFixIncome,
  onConfirm,
  owner,
}: {
  /** 이미 있는 지출 이름(칩에서 뺌) */
  taken: string[];
  initial: { name: string; chip: string | null; custom: boolean };
  /** 미계획 금액(이 줄을 더하기 전) */
  left0: number;
  masked: boolean;
  busy: boolean;
  /** 칩 끝 하나 더(“같이 쓰는 통장”을 숨겼을 때 나중에 켤 길) */
  onBack: () => void;
  /** 월급을 넘을 때 ‘월급 고치기’(W-01 3b 월급 금액 시트) */
  onFixIncome?: () => void;
  onConfirm: (o: {
    name: string;
    chip: string | null;
    amount: number;
    /** 메모 한 줄(2026-12-03) */
    memo?: string;
    /** ‘같이’ 줄의 사람별 금액(2026-12-07 ADR 0013). 있으면 amount는 둘의 합, 상위에서 starter로 변환해 저장 */
    shares?: { mine: number; partner: number };
    /** 누구 몫(owner를 줄 때만, 없으면 같이) */
    owner: LineOwnerSide;
    /** 직접 정하기 아이콘(2026-12-18, ‘직접 정하기’ 이름 시트에서 고른 것만) */
    art?: PickArtKey;
  }) => void;
  /** ‘누구 몫이에요?’ 섹션(20 ‘월급 탭 v3’ 줄 주인 1번, 연결된 두 사람만). 없으면 숨기고 ‘같이’ */
  owner?: { partnerName: string; myName: string };
}) {
  const [who, setWho] = useState<LineOwnerSide>('me');
  const [name, setName] = useState(initial.name);
  const [chip, setChip] = useState<string | null>(initial.chip);
  const [custom, setCustom] = useState(initial.custom);
  // 직접 정하기 아이콘(2026-12-18 사용자 결정): 이름 시트에서 고름. 칩으로 고르면 없음(칩 그림)
  const [art, setArt] = useState<PickArtKey | undefined>(undefined);
  // 2026-12-02 사용자 결정 ‘스테퍼’(W-11과 같은 구조): 1단계는 ‘무엇에 쓸까요?’만 고르고 2단계가 나머지.
  // 늘 1단계부터 연다(추가를 눌렀는데 2/2가 뜨지 않게)
  const [atPick, setAtPick] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  // ‘같이’(연결)면 내 몫·상대 몫 두 칸(2026-12-07 ADR 0013): 추가 화면에도 편집(W-01d)과 같은 두 칸.
  // owner가 있고 who가 ‘같이’일 때만 쓰고, 그 밖(나·상대)에는 위 단일 amount를 쓴다
  const [mine, setMine] = useState<number | null>(null);
  const [partner, setPartner] = useState<number | null>(null);
  // ‘직접 정하기’ 이름 시트(2026-12-02)
  const [nameSheet, setNameSheet] = useState(false);
  // 메모(2026-12-03 사용자 결정): 접힌 줄 → 시트
  const [memo, setMemo] = useState('');
  const [memoSheet, setMemoSheet] = useState(false);
  // 머리 ✕·‹ 그만두기 확인(2026-12-16 사용자 결정, 공통 훅 useLeaveConfirm)
  const leaveAsk = useLeaveConfirm();
  const shown = (v: number) => money(v, masked);
  // 2026-11-27 칩 한 벌(copy.spendChipGroups): 맨 위 ‘자주 쓰는 것’ + 주제 묶음.
  // 2026-12-02 사용자 결정: ‘자주 쓰는 것’에 올라온 칩도 제 주제 묶음에 그대로 둔다(주제로 찾는 사람에게는
  // ‘월세’가 ‘주거’에 없는 것처럼 보였음). 이미 있는 이름은 양쪽에서 뺌
  type SpendChip = { name: string; code: string };
  const spendGroups: readonly { title: string; category: string; chips: readonly SpendChip[] }[] =
    copy.spendChipGroups;
  const all: SpendChip[] = spendGroups.flatMap((g) => [...g.chips]);
  const topCodes: readonly string[] = copy.spendChipTop;
  // 예전 이름으로 만든 줄도 같은 칩으로 셈(copy.spendChipAliases)
  const free = (c: SpendChip) =>
    !taken.some((t) => t === c.name || copy.spendChipAliases[t] === c.code);
  const top = all
    .filter((c) => topCodes.includes(c.code) && free(c))
    .sort((x, y) => topCodes.indexOf(x.code) - topCodes.indexOf(y.code))
    .map((c) => ({ key: c.code, name: c.name, art: spendArtKey(c.code) }));
  const groups = spendGroups
    .map((g) => ({
      title: g.title,
      // 칩 안 20px 그림(2026-12-14, core `SPEND_ART`, W-11 저축·투자 칩과 같은 hg-chip__art 자리)
      chips: g.chips
        .filter(free)
        .map((c) => ({ key: c.code, name: c.name, art: spendArtKey(c.code) })),
    }))
    .filter((g) => g.chips.length > 0);
  // ‘같이’면 두 칸(합이 총액), 그 밖은 단일 amount. 판정은 모두 총액 기준(각 칸은 1만 원 단위가 아니어도 됨)
  const twoFields = !!owner && who === 'together';
  const myLabel = owner?.myName ?? '';
  const partnerLabel = owner?.partnerName ?? '';
  const total = twoFields ? (mine ?? 0) + (partner ?? 0) : (amount ?? 0);
  const entered = twoFields ? mine !== null || partner !== null : amount !== null;
  const unit = total > 0 && total % 10_000 !== 0;
  // 2026-12-07 사용자 결정: 0원 불가(터치 화면은 시트가 닫힌 뒤 칸 아래로 같은 말)
  const zeroAmount = entered && total === 0;
  // 새 줄이라 바꾸기 전 0원: 0원보다 커서 월급을 넘으면 ‘추가하기’를 막음(06 3-3, 2026-11-26)
  const check = planInputCheck({ left0, before: 0, after: total > 0 ? total : null });
  const ready = name.trim() !== '' && total > 0 && !unit && !check.blocked;
  // 입력한 게 있는지(✕·‹로 나갈 때 묻는 기준)
  // 2026-12-28 사용자 제보 “아무것도 수정 안 했는데 컨펌이 뜸”: 1단계에서 칩으로 고른 이름은 입력이 아니다
  const dirty =
    (custom && name.trim() !== '') ||
    amount !== null ||
    mine !== null ||
    partner !== null ||
    memo.trim() !== '';
  // ‹(머리 뒤로)는 한 겹씩: 2단계 → 1단계 → 화면 닫기.
  // 2026-12-16 사용자 결정 “추가하기 화면에서 뭔가 입력하고 뒤로가기 누르면 컨펌창 뜨기, 컨펌하고
  // 뒤로가면 데이터 초기화”(같은 날 ‘안 묻기’ 결정을 되돌림): 화면을 닫는 겹에서 입력한 게 있으면 묻고,
  // ‘그만둘게요’면 쓰던 입력을 버리고 닫는다(확인창 기준 ②)
  /** 쓰던 입력을 버리고 1단계로(2026-12-16 사용자 결정 “컨펌하고 뒤로가면 데이터 초기화”) */
  const resetToPick = () => {
    setName('');
    setChip(null);
    setAmount(null);
    setMine(null);
    setPartner(null);
    setMemo('');
    setAtPick(true);
  };
  // ‹(머리 뒤로)는 한 겹씩: 2단계 → 1단계 → 화면 닫기.
  // 2026-12-16 사용자 결정 “추가하기 화면에서 뭔가 입력하고 뒤로가기 누르면 컨펌창 뜨기, 컨펌하고
  // 뒤로가면 데이터 초기화” + “되살리라고 한 뒤로가기 확인창은 2/2에서 1/2로 가는 거임”:
  // **2단계 → 1단계**에서만 묻는다(그 겹에서 입력한 것이 사라지기 때문). 화면을 닫는 겹은 묻지 않는다
  const goBack = () => {
    if (!atPick) return leaveAsk.tryLeave(dirty, resetToPick);
    return onBack();
  };
  const pickChip = (c: { name: string; code: string }) => {
    setCustom(false);
    setName(c.name);
    setChip(c.code);
    setArt(undefined);
  };
  // 누구 몫을 ‘같이’로 바꾸면 단일 금액을 내 몫으로 옮겨 두 칸을 잇고, 다시 ‘나/상대’로 바꾸면 두 칸 합을 단일로(입력값 보존)
  const changeWho = (v: LineOwnerSide) => {
    if (v === 'together' && who !== 'together') {
      setMine(amount);
      setPartner(0);
    } else if (v !== 'together' && who === 'together') {
      setAmount(total > 0 ? total : null);
    }
    setWho(v);
  };
  return (
    <FormScreen
      title={copy.formSpendTitle}
      backLabel={copy.back}
      onBack={goBack}
      // 2026-12-16 사용자 결정 “2/2에서 입력된 금액이 있는 상태에서 x 버튼 눌리는 경우도 컨펌창 필요”
      action={
        <IconButton
          icon="x"
          label={sharedCopy.leaveLabel}
          ghost
          onClick={() => leaveAsk.tryLeave(dirty, onBack)}
        />
      }
      // 2026-12-16 사용자 결정 “이 영역도 제거하자”: 1단계에서 답한 줄은 두지 않는다
      // (고른 이름은 바로 아래 질문 문장에 그대로 나오고, 바꾸려면 ‹로 1단계로 간다).
      // 큰 히어로 문장도 없애고 같은 글을 질문 줄로 내렸다(아래 FormSection title).
      // 2026-12-29 사용자 결정 ‘추가 화면 단계 표시’: 머리 아래 ‘1/2’ 줄(FormScreen step)도 없애고
      // 단계 글자는 질문 줄 오른쪽(FormSection aside, FormStep)에 둔다
      primary={atPick ? undefined : { label: copy.addDone, disabled: !ready, loading: busy }}
      onSubmit={() => {
        if (!ready) return;
        onConfirm({
          name: name.trim(),
          chip,
          amount: total,
          ...(twoFields ? { shares: { mine: mine ?? 0, partner: partner ?? 0 } } : {}),
          memo: memo.trim() || undefined,
          owner: owner ? who : 'together',
          art: custom ? art : undefined,
        });
      }}
    >
      {atPick ? (
        // 1단계: 주제 밑줄 탭 + 그 주제 칩(2026-12-02 사용자 결정 ‘주제 탭 + 그림 칩’).
        // 고르면 바로 2단계(한 개 고르기라 확정 버튼 없음)
        <FormSection
          title={copy.formSpendNameQ}
          /* 질문 줄 오른쪽 단계 글자 ‘1/2’(2026-12-29) */
          aside={<FormStep index={1} total={2} />}
        >
          <NameChipGroups
            tabs
            label={copy.spendChipsLabel}
            topTitle={copy.spendChipTopTitle}
            top={top}
            groups={groups}
            // 2026-12-17 사용자 결정 “지출에서 빈 탭일 때도 문구 적어 줘야 할 듯”
            empty={copy.spendChipsEmpty}
            /* 2026-12-28 사용자 결정 “직접 정하기도 맨 마지막에 칩으로, 아이콘은 없이 + 직접 정하기”:
               2026-12-02에 질문 줄 오른쪽으로 뺐던 작은 테두리 버튼을 칩 줄 끝 칩으로 되돌렸다 */
            tail={
              <Chip small selected={false} onClick={() => setNameSheet(true)}>
                {`+ ${copy.spendEmpty.other}`}
              </Chip>
            }
            selected={custom ? null : chip}
            onPick={(c) => {
              pickChip({ name: c.name, code: c.key });
              setAtPick(false);
            }}
          />
        </FormSection>
      ) : (
        <>
          {/* 2단계에 이름 칸을 두지 않는다(2026-12-02): 고른 이름은 위에 쌓인 줄로 보이고,
              바꾸려면 그 줄 → 1단계 → ‘직접 정하기’ 시트(이름이 두 군데 보이지 않게) */}
          <FormSection
            // 2026-12-16 사용자 결정 “매달 얼마씩? 제거하고 그 자리에 ~을 매달 얼마씩 쓸까요?
            // 들어가게 하자 지금 말이 겹침”: 큰 히어로 문장을 없애고 같은 글을 질문 줄로 내렸다.
            // 이름 앞에는 W-01 줄과 같은 칩 그림.
            // 2026-12-29 사용자 결정 ‘추가 화면 2단계’: 첫 줄(고른 이름)은 작게 회색(lead), 오른쪽 ‘2/2’,
            // 그 아래 묻는 말만 크게. 이름이 문장이 아니라 이름표가 되어 뒤 조사 ‘에’도 붙이지 않는다
            aside={<FormStep index={2} total={2} />}
            title={
              <FormQuestion
                lead
                art={(() => {
                  const key = spendLineArtOf(name, art);
                  return key ? <Illustration name={key} className="hg-form__qart" /> : undefined;
                })()}
                lines={formHero({
                  name,
                  // 2026-12-16 사용자 결정 “금액 달라지게 보이게 하지 말고 그냥 고정문구로”: 금액을 넣지 않는다
                  amount: null,
                  verb: copy.formVerbSpend,
                  what: copy.formWhat,
                  money: shown,
                  objectJosa: true,
                })}
              />
            }
          >
            <FormAmount
              // ‘같이’면 내 몫·상대 몫 두 칸(W-01d와 같은 모양, 2026-12-07 ADR 0013)
              label={twoFields ? myLabel : copy.formMonthlyQ}
              showLabel={twoFields}
              sheetTitle={copy.formMonthlyKeypad}
              closeLabel={copy.close}
              confirmLabel={copy.ok}
              value={twoFields ? mine : amount}
              onChange={twoFields ? setMine : setAmount}
              second={
                twoFields
                  ? {
                      label: partnerLabel,
                      value: partner,
                      onChange: setPartner,
                      allowZero: true,
                    }
                  : undefined
              }
              // 2026-12-07 사용자 결정: 줄 금액 0원 불가(단 ‘같이’ 두 칸은 한쪽 0원 가능, 합만 0원 불가)
              allowZero={twoFields}
              // 2026-12-02 사용자 결정: 지출에도 빠른 금액 칩(두 칸일 때는 숨김, W-01d와 같음)
              quick={twoFields ? undefined : quickChips.spend}
              invalid={unit || zeroAmount}
              // 2026-12-03 ‘공통 인풋 규칙’: 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내(두 칸은 합 기준)
              error={unit ? copy.tenThousandUnit : zeroAmount ? copy.zeroAmount : undefined}
              below={
                <>
                  {entered && total > 0 && (
                    <PlanLeftHint left={check.left} text={shown} onFixIncome={onFixIncome} />
                  )}
                </>
              }
            />
          </FormSection>
          {owner && (
            <FormSection title={copy.ownerQ}>
              <OwnerChoice
                value={who}
                onChange={changeWho}
                partnerName={owner.partnerName}
                myName={owner.myName}
                title={false}
              />
            </FormSection>
          )}
          {/* 2026-12-03 사용자 결정: 항목마다 메모 한 줄 */}
          <FormFolds>
            <FormFold
              label={copy.foldMemo}
              value={memo || undefined}
              placeholder={copy.foldWrite}
              onClick={() => setMemoSheet(true)}
            />
          </FormFolds>
        </>
      )}
      {memoSheet && (
        <MemoSheet
          value={memo}
          onClose={() => setMemoSheet(false)}
          onDone={(v) => {
            setMemo(v);
            setMemoSheet(false);
          }}
        />
      )}
      {nameSheet && (
        <NameSheet
          title={copy.formSpendNameQ}
          placeholder={copy.nameExampleSpend}
          // 칩에 없는 이름(직접 정한 이름)이면 그 이름을 채워서 엶
          initial={chip === null ? name : ''}
          // 2026-12-18 ‘직접 정하기 아이콘’: 지출 세트 12개, 칩 이름을 그대로 입력하면 칩 그림
          artSet="spend"
          initialArt={chip === null ? art : undefined}
          chipArt={spendLineArt}
          onClose={() => setNameSheet(false)}
          onConfirm={(v, a) => {
            setCustom(true);
            setChip(null);
            setArt(a);
            setName(v);
            setNameSheet(false);
            setAtPick(false);
          }}
        />
      )}
      {leaveAsk.modal}
    </FormScreen>
  );
}
