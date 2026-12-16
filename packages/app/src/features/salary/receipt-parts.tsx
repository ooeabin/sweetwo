import { planInputCheck, formatWon, type LineOwnerSide } from '@sweetwo/core';
import {
  AmountInput,
  BottomSheet,
  Button,
  PaydayPicker,
  SegChoice,
  ShortText,
} from '@sweetwo/ui';
import { useState, type ReactNode } from 'react';
import { MASKED } from '../../shared/mask';
import { speakMasked } from '../../shared/masked-text';
import { PersonDot } from '../../shared/person';
import { copy } from './copy';
import { useMe, usePartner, useSpace } from './data';

const NAME_MAX = 20;
/** 메모 한 줄(2026-12-03, 서버 split_line.memo·goal.memo와 같은 한도) */
export const MEMO_MAX = 40;

/**
 * 줄 주인 ‘누구 몫이에요?’(20 ‘월급 탭 v3’ 줄 주인 1번, 2026-11-30 ADR 0011): SegChoice 세 칸 ‘{내 닉네임}’ / ‘{상대 닉네임}’ / ‘같이’
 * (2026-12-16 사용자 결정: 본인 → 파트너 → 같이 순서, 두 사람 이름 앞 프로필 사진)
 * (2026-12-01 사용자 결정으로 ‘나’ → 내 닉네임, 2026-12-07 ADR 0013으로 ‘반반’ → ‘같이’). myName = 내 닉네임, 없으면 ‘나’.
 * 보일지는 부르는 쪽이 core ownerChoiceShown(연결된 두 사람만)·ownerChangeable(주인만)로 정함. partnerName = 애칭, 없으면 ‘파트너’
 */
export function OwnerChoice({
  value,
  onChange,
  partnerName,
  myName,
  title = true,
}: {
  value: LineOwnerSide;
  onChange: (v: LineOwnerSide) => void;
  partnerName: string;
  myName: string;
  /** 작은 제목 “누구 몫이에요?”(금액 시트). FormSection 안에서는 섹션 제목이 대신함 */
  title?: boolean;
}) {
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const starterId = space.data?.created_by;
  const meId = me.data?.id;
  const partnerId = partner.data?.id;
  const my = myName || copy.ownerMeFallback;
  const theirs = partnerName || copy.partnerFallback;
  const choice = (
    <SegChoice
      label={copy.ownerQ}
      variant="buttons"
      items={[
        {
          value: 'me' as const,
          label: my,
          art: <PersonDot name={my} starter={!!meId && starterId === meId} userId={meId} size="sm" />,
        },
        {
          value: 'partner' as const,
          label: theirs,
          art: (
            <PersonDot
              name={theirs}
              starter={!!partnerId && starterId === partnerId}
              userId={partnerId}
              size="sm"
            />
          ),
        },
        { value: 'together' as const, label: copy.ownerTogether },
      ]}
      value={value}
      onChange={onChange}
    />
  );
  if (!title) return choice;
  return (
    <div className="hg-stack" style={{ gap: 'var(--space-3)' }}>
      <p className="hg-form__qtitle">{copy.ownerQ}</p>
      {choice}
    </div>
  );
}

/**
 * 줄 금액 입력 아래 월급 넘김 안내(06 3-3, 2026-11-26 사용자 결정): 월급을 넘으면 “월급보다 300,000원 많아요”
 * (금액만 danger, 나머지는 평소 색) + 회색 글자 버튼 ‘월급 고치기’(onFixIncome이 있을 때만).
 * 2026-12-04 사용자 결정: 넘지 않을 때 보여 주던 “미계획 금액 80,000원” 한 줄은 없앰(칸 아래 글이 길어지기만 했음).
 * text = 금액 표기(가리기면 “•••”). 막을지는 부르는 화면이 core planInputCheck로 정함
 */
export function PlanLeftHint({
  left,
  text,
  onFixIncome,
}: {
  left: number;
  text: (v: number) => string;
  onFixIncome?: () => void;
}) {
  if (left >= 0) return null;
  return (
    <>
      <p className="hg-help" aria-live="polite">
        {copy.overIncome[0]}
        <span className="hg-over">{speakMasked(text(-left))}</span>
        {copy.overIncome[1]}
      </p>
      {onFixIncome && (
        <button
          type="button"
          className="hg-btn hg-btn--link"
          style={{ alignSelf: 'flex-start' }}
          onClick={onFixIncome}
        >
          {copy.fixIncome}
        </button>
      )}
    </>
  );
}

/**
 * W-01 금액 시트(20 W-01 7번): 이름(직접 추가 줄만) + 금액(1만 원 단위, 0원 가능, 좁은 창 키패드)
 * + 바뀐 뒤 여유 자금. 주 버튼(확인/추가하기), 저금 줄은 회색 글자 버튼 ‘저금 보기’, 지울 수 있으면 danger 글자 ‘지우기’.
 * left0 = 이 줄을 뺀 여유 자금(수입 − 다른 줄 합). masked면 바뀐 뒤 여유 자금도 “•••”(금액 칸은 그대로, 11 8장)
 * 2026-11-26: 늘려서 월급을 넘으면 주 버튼을 막고 “월급보다 n 많아요” + ‘월급 고치기’(onFixIncome, core planInputCheck)
 */
export function PlanSheet({
  title,
  titleArt,
  amount: initial,
  name: initialName,
  memo: initialMemo,
  renamable,
  left0,
  confirmLabel,
  busy,
  onConfirm,
  onClose,
  onItem,
  onRemove,
  ownerName,
  masked,
  onFixIncome,
  owner,
  shares,
}: {
  title: string;
  /** 제목 앞 항목 그림(2026-12-16 “항목 바텀 모달에 항목 이름 앞에도 항목 이모지”) */
  titleArt?: ReactNode;
  amount: number;
  name?: string;
  /** 줄 메모 한 줄(2026-12-03). 주면 칸이 보이고, 비우고 저장하면 지움 */
  memo?: string;
  renamable?: boolean;
  left0: number;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: (
    amount: number,
    name: string,
    owner?: LineOwnerSide,
    memo?: string,
    starter?: number,
  ) => void;
  onClose: () => void;
  /** 줄 상세로(지출 W-01d, 저축·투자 W-10). 지우기·이름·메모는 모두 그 화면에서(2026-12-04) */
  onItem?: () => void;
  /** 템플릿 초안에서 이 줄 빼기(‘상세 보기’ 옆 빨간 글자, 2026-12-17) */
  onRemove?: () => void;
  /** 한 사람 몫 줄이면 금액 칸 위에 그 사람 이름(2026-12-17 “같이가 아닌 항목에도 누구 몫인지 이름”) */
  ownerName?: string;
  masked?: boolean;
  /** 월급을 넘을 때 ‘월급 고치기’(W-01 3b 월급 금액 시트). 없으면 문구만 */
  onFixIncome?: () => void;
  /** ‘누구 몫이에요?’(줄 주인 1·7번, 바꿀 수 있는 줄만). 없으면 섹션 없음 */
  owner?: { value: LineOwnerSide; partnerName: string; myName: string };
  /**
   * ‘같이’ 줄 사람별 금액(2026-12-07 ADR 0013): 연결된 두 사람의 ‘같이’ 줄이면 두 칸(내 몫 위·상대 몫 아래).
   * 총액 = 두 칸 합, 각 칸은 1만 원 단위가 아니어도 됨. 저장은 onConfirm의 starter로(시작한 사람 몫)
   */
  shares?: {
    mine: number;
    partner: number;
    myName: string;
    partnerName: string;
    iAmStarter: boolean;
  };
}) {
  const [v, setV] = useState<number | null>(initial);
  const [mineV, setMineV] = useState<number | null>(shares?.mine ?? null);
  const [partnerV, setPartnerV] = useState<number | null>(shares?.partner ?? null);
  const [who, setWho] = useState<LineOwnerSide | null>(owner?.value ?? null);
  const [name, setName] = useState(initialName ?? '');
  const [memo, setMemo] = useState(initialMemo ?? '');
  const two = !!shares;
  // 두 칸이면 총액 = 합(각 칸은 1만 원 단위가 아니어도 되고, 총액만 1만 원 단위)
  const total = two ? (mineV ?? 0) + (partnerV ?? 0) : v;
  const check = planInputCheck({ left0, before: initial, after: total });
  const unit = total !== null && total % 10_000 !== 0;
  // 2026-12-07 사용자 결정: 줄 금액은 0원 불가(AmountInput이 “0원보다 큰 금액을 넣어 주세요”)
  const valid =
    total !== null && total > 0 && !unit && !check.blocked && (!renamable || name.trim().length > 0);
  const starterOf = () =>
    two ? (shares.iAmStarter ? (mineV ?? 0) : (partnerV ?? 0)) : undefined;
  const won = (x: number) => (masked ? MASKED : formatWon(x));
  return (
    <BottomSheet
      title={title}
      titleArt={titleArt}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <>
          <Button
            block
            variant="primary"
            disabled={!valid}
            loading={busy}
            onClick={() =>
              total !== null &&
              onConfirm(total, name.trim(), who ?? undefined, memo?.trim(), starterOf())
            }
          >
            {confirmLabel}
          </Button>
          {/* 2026-12-04 사용자 결정 “상세 보기 누르기 힘들 것 같은데 … 밑줄?”: 주 버튼 아래 가운데 글자 버튼에 밑줄을 둬
              누를 수 있다는 걸 분명히(글 속 링크와 같은 모양, DESIGN ‘포커스·링크’). 누르는 칸은 hg-btn--link 규칙대로 44 */}
          {/* 2026-12-17 사용자 결정 “상세보기 옆에 항목지우기 버튼도 같은 스타일인데 에러 컬러로”:
              ‘상세 보기’와 나란히 빨간 밑줄 글자 ‘항목 지우기’. 템플릿 초안에서만 빼서 확인창은 없다(확인창 기준 ①) */}
          {(onItem || onRemove) && (
            <div className="hg-row" style={{ justifyContent: 'center', gap: 'var(--space-4)' }}>
              {onItem && (
                <button
                  type="button"
                  className="hg-btn hg-btn--link hg-btn--underline"
                  onClick={onItem}
                >
                  {copy.seeItem}
                </button>
              )}
              {onRemove && (
                <button
                  type="button"
                  className="hg-btn hg-btn--link hg-btn--underline hg-btn--danger-text"
                  onClick={onRemove}
                >
                  {copy.removeLine}
                </button>
              )}
            </div>
          )}
        </>
      }
    >
      <div className="hg-stack" style={{ gap: 'var(--space-3)' }}>
        {renamable && (
          <ShortText label={copy.newLineName} value={name} onChange={setName} max={NAME_MAX} />
        )}
        {/* 2026-12-03 사용자 결정: 줄마다 메모 한 줄(여기서 고치고 지움) */}
        {initialMemo !== undefined && (
          <ShortText
            label={copy.memoLabel}
            value={memo}
            onChange={setMemo}
            max={MEMO_MAX}
            placeholder={copy.memoPlaceholder}
          />
        )}
        <AmountInput
          // ‘같이’ 줄이면 내 몫(위)·상대 몫(아래) 두 칸, 아니면 총액 한 칸(2026-12-07 ADR 0013)
          label={two ? shares.myName : (ownerName ?? title)}
          showLabel={two || !!ownerName}
          value={two ? mineV : v}
          onChange={two ? setMineV : setV}
          second={
            two
              ? {
                  label: shares.partnerName,
                  value: partnerV,
                  onChange: setPartnerV,
                  allowZero: true,
                }
              : undefined
          }
          // 2026-12-03 ‘공통 인풋 규칙’: 총액이 1만 원 단위가 아니면 읽기 줄 자리에 빨간 안내(줄이 늘지 않음)
          error={unit ? copy.tenThousandUnit : undefined}
          // 바뀐 뒤 미계획 금액은 금액 바로 아래, 줄 설정(7a)도 금액 칸 아래·키패드 위(AmountInput extra).
          // 좁은 창 키패드는 늘 본문 맨 아래: 본문이 넘치면 금액 칸과 키패드는 붙어 있고 그 사이만 스크롤(2026-11-29)
          extra={
            <>
              <PlanLeftHint left={check.left} text={won} onFixIncome={onFixIncome} />
              {owner && who && (
                <OwnerChoice
                  value={who}
                  onChange={setWho}
                  partnerName={owner.partnerName}
                  myName={owner.myName}
                />
              )}
            </>
          }
        />
      </div>
    </BottomSheet>
  );
}

/**
 * W-01 월급 줄 금액 시트(20 W-01 3b): 월급 금액(좁은 창 숫자 키패드, 0원 가능)과 계획 금액 초과 안내.
 * 월급날이 아직 없고 금액이 0보다 크면 월급날 휠도 같이(S-11c와 같은 규칙, 월급날 없이는 확인 목록을 못 만듦).
 * planned = 월급 계획 줄 합(보내기 줄 뺌), others = 합쳐서에서 상대 월급(각자는 0)
 */
export function IncomeSheet({
  title,
  titleArt,
  amount: initial,
  planned,
  others,
  askDay,
  masked,
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  /** 제목 앞 사람 사진(2026-12-16 “냥 월 수입 금액같이 이름 나오는 곳에도 동일하게”) */
  titleArt?: ReactNode;
  amount: number;
  planned: number;
  others: number;
  /** 월급날이 없을 때(금액이 0보다 크면 월급날 고르기를 보임) */
  askDay: boolean;
  masked?: boolean;
  busy?: boolean;
  onConfirm: (amount: number, day: number | 'last' | null) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState<number | null>(initial);
  const [day, setDay] = useState<number | 'last' | null>(25);
  const left = others + (v ?? 0) - planned;
  const needDay = askDay && (v ?? 0) > 0;
  const won = (x: number) => (masked ? MASKED : formatWon(x));
  return (
    <BottomSheet
      title={title}
      titleArt={titleArt}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <Button
          block
          variant="primary"
          disabled={v === null || (needDay && day === null)}
          loading={busy}
          onClick={() =>
            v !== null && !(needDay && day === null) && onConfirm(v, needDay ? day : null)
          }
        >
          {copy.ok}
        </Button>
      }
    >
      <div className="hg-stack" style={{ gap: 'var(--space-3)' }}>
        <AmountInput
          label={title}
          value={v}
          onChange={setV}
          allowZero
          // 월급 고치기는 막지 않음(2026-11-26): 넘으면 “계획이 월급보다 n 많아요”(금액만 빨강)만.
          // 월급날 고르기도 금액 칸 아래·키패드 위(AmountInput extra, 키패드는 본문 맨 아래, 2026-11-29)
          extra={
            <>
              {left < 0 && (
                <p className="hg-help" aria-live="polite">
                  {copy.overPlan[0]}
                  <span className="hg-over">{speakMasked(won(-left))}</span>
                  {copy.overPlan[1]}
                </p>
              )}
              {needDay && (
                <PaydayPicker
                  label={copy.incomeDay}
                  value={day}
                  onChange={setDay}
                  lastLabel={copy.paydayLast}
                  customLabel={copy.paydayCustom}
                  rangeError={copy.paydayRange}
                  hint={copy.paydayShortMonth}
                />
              )}
            </>
          }
        />
      </div>
    </BottomSheet>
  );
}

/**
 * 메모 시트(2026-12-03 사용자 결정 “모든 지출 저금 항목들에 대해서 메모가 가능하도록”): 한 줄 글자 칸(40자).
 * 비우고 ‘확인’하면 메모를 지운다. W-01e·W-11 접힌 줄과 W-01 줄 금액 시트가 같이 씀
 */
export function MemoSheet({
  value,
  onClose,
  onDone,
}: {
  value: string;
  onClose: () => void;
  onDone: (v: string) => void;
}) {
  const [v, setV] = useState(value);
  return (
    <BottomSheet
      title={copy.foldMemo}
      onClose={onClose}
      closeLabel={copy.close}
      actions={
        <Button block variant="primary" onClick={() => onDone(v.trim())}>
          {copy.ok}
        </Button>
      }
    >
      <ShortText
        label={copy.memoLabel}
        value={v}
        onChange={setV}
        max={MEMO_MAX}
        placeholder={copy.memoPlaceholder}
      />
    </BottomSheet>
  );
}
