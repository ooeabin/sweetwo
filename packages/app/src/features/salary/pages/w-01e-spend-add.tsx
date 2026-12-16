import { planInputCheck, quickChips, spendArtKey } from '@sweetwo/core';
import type { LineOwnerSide } from '@sweetwo/core';
import {
  Button,
  FormAmount,
  FormFold,
  FormFolds,
  FormHero,
  FormScreen,
  FormSection,
  IconButton,
} from '@sweetwo/ui';
import { useState } from 'react';
import { useLeaveConfirm } from '../../../shared/confirm';
import { money } from '../../../shared/mask';
import { copy, spendLineArt } from '../copy';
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
    /** 누구 몫(owner를 줄 때만, 없으면 같이) */
    owner: LineOwnerSide;
  }) => void;
  /** ‘누구 몫이에요?’ 섹션(20 ‘월급 탭 v3’ 줄 주인 1번, 연결된 두 사람만). 없으면 숨기고 ‘같이’ */
  owner?: { partnerName: string; myName: string };
}) {
  const [who, setWho] = useState<LineOwnerSide>('together');
  const [name, setName] = useState(initial.name);
  const [chip, setChip] = useState<string | null>(initial.chip);
  const [custom, setCustom] = useState(initial.custom);
  // 2026-12-02 사용자 결정 ‘스테퍼’(W-11과 같은 구조): 1단계는 ‘무엇에 쓸까요?’만 고르고 2단계가 나머지.
  // 늘 1단계부터 연다(추가를 눌렀는데 2/2가 뜨지 않게)
  const [atPick, setAtPick] = useState(true);
  const [amount, setAmount] = useState<number | null>(null);
  // ‘직접 정하기’ 이름 시트(2026-12-02)
  const [nameSheet, setNameSheet] = useState(false);
  // 메모(2026-12-03 사용자 결정): 접힌 줄 → 시트
  const [memo, setMemo] = useState('');
  const [memoSheet, setMemoSheet] = useState(false);
  // 머리 ✕·‹ 그만두기 확인(2026-12-02 사용자 결정: 입력한 게 있을 때만, 2026-12-04 공통 훅 useLeaveConfirm)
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
  const unit = amount !== null && amount % 10_000 !== 0;
  // 2026-12-07 사용자 결정: 0원 불가(터치 화면은 시트가 닫힌 뒤 칸 아래로 같은 말)
  const zeroAmount = amount === 0;
  // 새 줄이라 바꾸기 전 0원: 0원보다 커서 월급을 넘으면 ‘추가하기’를 막음(06 3-3, 2026-11-26)
  const check = planInputCheck({ left0, before: 0, after: amount });
  const ready = name.trim() !== '' && amount !== null && amount > 0 && !unit && !check.blocked;
  // 입력한 게 있는지(✕·‹로 나갈 때 묻는 기준, 2026-12-02 사용자 결정)
  const dirty = name.trim() !== '' || amount !== null || memo.trim() !== '';
  // ‹(머리 뒤로)는 한 겹씩: 2단계 → 1단계 → 화면 닫기.
  // 2026-12-02 사용자 제보: 화면을 닫는 한 겹에서는 ✕와 같게 물어본다
  const goBack = () => {
    if (!atPick) return setAtPick(true);
    return leaveAsk.tryLeave(dirty, onBack);
  };
  const pickChip = (c: { name: string; code: string }) => {
    setCustom(false);
    setName(c.name);
    setChip(c.code);
  };
  return (
    <FormScreen
      title={copy.formSpendTitle}
      backLabel={copy.back}
      onBack={goBack}
      action={
        <IconButton
          icon="x"
          label={leaveAsk.label}
          ghost
          onClick={() => leaveAsk.tryLeave(dirty, onBack)}
        />
      }
      step={
        atPick
          ? { index: 1, total: 2 }
          : {
              index: 2,
              total: 2,
              done: [
                {
                  label: copy.formSpendNameQ,
                  value: name || copy.spendEmpty.other,
                  // 2026-12-16 사용자 결정: 고른 항목 이름 앞에 W-01 줄과 같은 칩 그림
                  art: spendLineArt(name),
                  onClick: () => setAtPick(true),
                },
              ],
            }
      }
      hero={
        atPick ? undefined : (
          <FormHero
            lines={formHero({
              name,
              amount,
              verb: copy.formVerbSpend,
              what: copy.formWhat,
              money: shown,
            })}
          />
        )
      }
      primary={atPick ? undefined : { label: copy.addDone, disabled: !ready, loading: busy }}
      onSubmit={() =>
        amount !== null &&
        onConfirm({
          name: name.trim(),
          chip,
          amount,
          memo: memo.trim() || undefined,
          owner: owner ? who : 'together',
        })
      }
    >
      {atPick ? (
        // 1단계: 주제 밑줄 탭 + 그 주제 칩(2026-12-02 사용자 결정 ‘주제 탭 + 그림 칩’).
        // 고르면 바로 2단계(한 개 고르기라 확정 버튼 없음)
        <FormSection
          title={copy.formSpendNameQ}
          /* 2026-12-02 사용자 결정: ‘직접 정하기’는 질문 줄 오른쪽 끝(작은 테두리 버튼),
             누르면 이름 시트 → 바로 2단계. 칩 틈에 섞여 있어 모양도 자리도 애매하던 것을 옮김 */
          aside={
            <Button variant="outline" size="sm" onClick={() => setNameSheet(true)}>
              {copy.spendEmpty.other}
            </Button>
          }
        >
          <NameChipGroups
            tabs
            label={copy.spendChipsLabel}
            topTitle={copy.spendChipTopTitle}
            top={top}
            groups={groups}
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
            title={copy.formMonthlyQ}
            aside={left0 > 0 ? `${copy.leftoverLabel} ${shown(left0)}` : undefined}
          >
            <FormAmount
              label={copy.formMonthlyQ}
              sheetTitle={copy.formMonthlyKeypad}
              closeLabel={copy.close}
              confirmLabel={copy.ok}
              value={amount}
              onChange={setAmount}
              // 2026-12-07 사용자 결정: 줄 금액 0원 불가
              allowZero={false}
              // 2026-12-02 사용자 결정: 지출에도 빠른 금액 칩(저축·투자보다 한 단계 아래 5·10·30만, 누를 때마다 더함)
              quick={quickChips.spend}
              invalid={unit || zeroAmount}
              // 2026-12-03 ‘공통 인풋 규칙’: 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내
              error={unit ? copy.tenThousandUnit : zeroAmount ? copy.zeroAmount : undefined}
              below={
                <>
                  {amount !== null && (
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
                onChange={setWho}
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
      {leaveAsk.modal}
      {nameSheet && (
        <NameSheet
          title={copy.formSpendNameQ}
          placeholder={copy.nameExampleSpend}
          // 칩에 없는 이름(직접 정한 이름)이면 그 이름을 채워서 엶
          initial={chip === null ? name : ''}
          onClose={() => setNameSheet(false)}
          onConfirm={(v) => {
            setCustom(true);
            setChip(null);
            setName(v);
            setNameSheet(false);
            setAtPick(false);
          }}
        />
      )}
    </FormScreen>
  );
}
