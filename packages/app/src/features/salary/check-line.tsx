import type { PayCheckLine } from '@sweetwo/api';
import { formatDot2, kstDateOf, todayKst } from '@sweetwo/core';
import { BottomSheet, Button, Field, TransferRow } from '@sweetwo/ui';
import { MoneyField } from './money-field';
import { useState, type ReactNode } from 'react';
import { money, useMask } from '../../shared/mask';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { useCheck, type CheckEntry, type CheckResult } from './data';

const LINE_NAMES = { fixed: '고정지출', living: '생활비' } as const;

// 줄 앞 칸(LineLead: 종류 그림·저금 진행 원)은 2026-11-15 3차 검토에서 없앰: W-02 한 줄에 원은 체크 원 하나(진행은 보조 줄 글자)

/**
 * 저금 줄 이름 = 저금 항목 이름. 주인은 이름에 붙이지 않고 이름 앞 작은 꼬리표 “나” / “{이름}”으로(20 ‘월급 탭 v3’ 줄 주인 2번,
 * 2026-11-30 ADR 0011. 예전 합쳐서 “찬우 적금”)
 */
export const goalLineName =
  (goals: { id: string; name: string }[]) => (id: string | null | undefined) =>
    goals.find((x) => x.id === id)?.name ?? '';

/** 줄 이름: 저금은 저금 항목 이름, 직접 추가 줄은 그 이름(용돈 줄은 2026-12-01 없앰) */
export function lineName(
  l: Pick<PayCheckLine, 'kind' | 'goal_id' | 'user_id' | 'name'>,
  goalName: (id: string | null) => string,
) {
  if (l.kind === 'saving') return goalName(l.goal_id);
  if (l.kind === 'fixed' || l.kind === 'living') return LINE_NAMES[l.kind];
  // 직접 추가 줄(옛 보내기·같이 쓰는 통장 줄은 2026-11-30 서버가 바꾸거나 지움, ADR 0011)
  return l.name ?? '';
}

const amountOf = (l: PayCheckLine) => l.actual ?? l.planned;
/**
 * 다른 금액으로 확인한 사유(2026-12-18, `pay_check_line.note`). DB 타입은 `supabase gen types` 결과만 쓰는데
 * 이 열은 20270214090000로 막 더해져 아직 그 파일에 없다(다음 gen types 때 들어온다)
 */
const lineNote = (l: PayCheckLine): string | undefined =>
  (l as { note?: string | null }).note ?? undefined;

/**
 * 체크가 끝난 뒤 Toast(20 W-02 4·5번, 2026-11-12): 체크리스트가 이번에 끝났으면 그 하나만 “{월}월 {일}일 월급, 계획대로 됐어요”
 * (‘못 함’이 섞이면 “…마쳤어요”), 아니면 줄 Toast(저금 “{이름}에 {금액} 더했어요”, 지출 “체크했어요”, 건너뜀 “{이름}, 이번 달은 건너뛰었어요”).
 * 2026-12-04 사용자 결정으로 ‘되돌리기’는 없앰: 줄을 다시 누르면 체크가 풀린다
 */
export function checkToast(
  res: CheckResult,
  o: {
    line: PayCheckLine;
    name: string;
    goalName?: string;
    amount: string;
    to: 'checked' | 'skipped';
    personName: (id: string | null) => string | null;
  },
) {
  if (res.r === 'already_checked')
    return toast(copy.alreadyChecked(o.personName(o.line.checked_by) ?? ''));
  if (res.r === 'closed') return toast(copy.closed);
  if (res.finish) return toast(copy.monthFinished(res.finish.start, res.finish.kind));
  if (o.to === 'skipped') return toast(copy.skippedDone(o.name));
  toast(o.line.kind === 'saving' ? copy.addedToGoal(o.goalName ?? o.name, o.amount) : copy.checked);
}

/**
 * 체크리스트 줄 하나(W-02, W-05, W-10). 디자인 시스템 TransferRow(체크 칸 + 이름 + 금액).
 * 체크 = 바로 완료, 저금이면 저금 항목 모은 금액에 더하고 Toast. 다시 누르면 풀림.
 * ‘못 함’ 줄(2026-11-12 D2)은 빈 원·취소선 없음 + 보조 줄 “이번 달은 못 했어요”, 화면 읽기 “{이름} 못 함”. 체크 칸을 누르면 체크.
 * 줄(이름·금액)을 누르면 시트: ‘보냈어요’(체크) + ‘다른 금액으로 했어요’(W-02a) + 글자 버튼 ‘이번 달은 건너뛸게요’(`hg-btn--quiet`, 2026-11-23)
 * + 저금 줄은 글자 버튼 ‘저금 보기’(W-10, 체크한 줄도). 줄마다 링크를 반복하지 않음(2026-11-03).
 * 줄 앞 칸 없음(한 줄에 원 하나, 2026-11-15). 저금 줄 진행 글자는 2026-12-17 ‘목표 금액 없애기’로 없앰
 */
export function CheckLine({
  line,
  name,
  goalName,
  personName,
  meId,
  readOnly,
  viewOnly = false,
  onOtherAmount,
  lead,
  keepCheck,
  entry = 'w02',
  changed = false,
  auto,
  sub,
  owner,
  last = false,
  onFinish,
}: {
  line: PayCheckLine;
  name: string;
  /** 토스트 “{이름}에 {금액} 더했어요”의 저금 항목 이름(줄 글자가 이름이 아닌 곳: 저금 항목 상세) */
  goalName?: string;
  personName: (id: string | null) => string | null;
  meId: string | undefined;
  /** 지난 사이클(읽기 전용) */
  readOnly?: boolean;
  /** 파트너 줄 보기만(2026-11-03 대신 체크 없앰): 체크 칸 없이 상태만 */
  viewOnly?: boolean;
  /** 시트 ‘다른 금액으로 했어요’(W-02a) */
  /**
   * 다른 금액으로 확인(2026-12-18 사용자 결정 “화면 넘어가게 하지 말고 그 바텀시트 내에서
   * 어떤 금액으로 했는지(필수), 사유(선택) 받자”): 같은 시트 안에서 금액·사유를 받아 넘긴다
   */
  onOtherAmount?: (amount: number, note?: string) => void | Promise<void>;
  /** 줄 앞 아이콘(홈) */
  lead?: ReactNode;
  /** 체크할 수 없는 줄에도 빈 체크 칸을 남김(‘전체’ 칩 정렬, 2026-12-18) */
  keepCheck?: boolean;
  /** 분석 checklist_line_checked entry */
  entry?: CheckEntry;
  /** 상대가 방금 바꿈(2초 강조) */
  changed?: boolean;
  /** 자동 줄 알약 글자(2026-11-13 W-02 2번 “자동 26일”, “자동 확인”) */
  auto?: string;
  /**
   * W-02 줄(2026-11-23 C안): 주면 체크 원 대신 상태 줄(할 일 점 + ›, 끝남 ✓, 건너뜀 –)이고, 보조 줄 기본은 이 글자(종류).
   * 줄 전체가 버튼이고 누르면 늘 줄 시트(계획대로 했어요 / 다른 금액으로 했어요 / 건너뛸게요, 끝남은 체크 풀기 포함)
   */
  sub?: string;
  /**
   * 줄 주인 꼬리표(20 ‘월급 탭 v3’ 줄 주인 2번): tag = 이름 앞 작은 회색 “{내 닉네임}” / “{상대 닉네임}”(2026-12-01, 예전 “나”), spoken = 화면 읽기 “{spoken} 몫, …”.
   * ‘같이’ 줄은 없음
   */
  owner?: { tag: string; spoken: string };
  /**
   * 이 줄이 이번 달 마지막 남은 줄(2026-12-14 ADR 0014 결정 4): 확인창이 “이번 달 결산이 완료돼요”를 알려 준다
   */
  last?: boolean;
  /** 이번 체크로 확인이 끝났을 때(결산). 화면이 결산 안내 → 광고 → 결산표로 이어 간다 */
  onFinish?: (f: NonNullable<CheckResult['finish']>) => void;
}) {
  const { masked } = useMask();
  // 화면 읽기 이름: 주인 있는 줄은 “예빈 몫, 공과금”
  const said = owner ? copy.ownerSpoken(owner.spoken, name) : name;
  const check = useCheck(entry);
  const [sheet, setSheet] = useState(false);
  // 2026-12-18: 같은 시트에서 금액·사유를 받는 상태
  const [otherOpen, setOtherOpen] = useState(false);
  const [otherAmount, setOtherAmount] = useState<number | null>(null);
  const [otherNote, setOtherNote] = useState('');
  // 2026-12-18 사용자 결정 “줄 긋기 애니메이션은 완료 시점 한 번만”: 이 화면에서 방금 끝낸 줄만 그어 보인다
  const [justDone, setJustDone] = useState(false);
  // 저장하는 동안(2026-11-06): 누른 쪽 모양을 바로 보여 주고 두 번 누르기를 막음. 실패하면 원래대로
  const [pending, setPending] = useState<'checked' | 'wait' | null>(null);
  const done = line.state === 'checked';
  const skipped = line.state === 'skipped';
  const amount = money(amountOf(line), masked);

  // 체크 칸: 체크한 줄은 풂, 체크 안 한 줄과 ‘못 함’ 줄은 체크(2026-11-12 D2)
  const toggle = async () => {
    if (pending) return;
    const to = done ? 'wait' : 'checked';
    setPending(to);
    try {
      const res = await check(line, to);
      setJustDone(to === 'checked' && res.r === 'ok');
      if (res.finish && onFinish) onFinish(res.finish);
      if (to === 'wait' && res.r === 'ok') return;
      checkToast(res, {
        line,
        name,
        goalName,
        amount: money(line.planned, masked),
        to: 'checked',
        personName,
      });
    } catch {
      toast(copy.failed, { label: copy.retry, onClick: () => void toggle() });
    } finally {
      setPending(null);
    }
  };
  const shownDone = pending ? pending === 'checked' : done;

  const when = line.checked_at ? formatDot2(kstDateOf(line.checked_at)) : null;
  const checkMeta = skipped ? (
    copy.skipped
  ) : done && when ? (
    line.checked_by && line.checked_by !== meId ? (
      <>
        <span className="hg-transfer__who">{personName(line.checked_by) ?? ''}</span>
        {copy.checkedAt(when)}
      </>
    ) : (
      copy.checkedAt(when)
    )
  ) : undefined;
  // 상태 줄(W-02, 2026-11-23 C안): 할 일은 이름 앞 점 + ›, 끝남은 slate + ✓, 건너뜀은 취소선 + –, 때가 아니면 보통 글자
  const button = sub !== undefined;
  // 자동 줄이 나가는 날 전이면 아직 때가 아님(점 없음, 보조 줄에 날짜)
  const early = !!line.auto && !!line.auto_due && line.auto_due > todayKst();
  const waiting = !shownDone && !skipped && (readOnly || early);
  const tone = skipped ? 'skipped' : shownDone ? 'done' : waiting ? 'wait' : 'go';
  const autoNote = early
    ? copy.waitAuto(copy.payday(Number((line.auto_due ?? '').slice(8, 10))))
    : undefined;
  // 보기만 줄(남의 몫 손 줄, 줄 주인 4번): 끝난 줄만 “완료”
  // (2026-12-18 사용자 결정 “‘대기’ 문구는 빼자”: 아직 안 한 줄은 글자를 두지 않는다)
  const statusMeta = viewOnly
    ? skipped
      ? copy.skippedMeta
      : shownDone
        ? copy.viewDoneText
        : undefined
    : skipped
      ? copy.skippedMeta
      : shownDone && line.auto && !line.checked_by
        ? copy.autoSent
        : (autoNote ?? sub);
  // 2026-12-18 사용자 결정 “금액이 바뀐 경우는 리스트에서 어떻게 표현해 주지”:
  // 금액 자리는 실제 금액 하나만 두고, 이름 아래 보조 줄에 계획 금액(사유를 적었으면 뒤에 이어서)
  const changedAmount =
    shownDone && line.actual != null && line.actual !== line.planned
      ? copy.plannedWas(money(line.planned, masked), lineNote(line))
      : undefined;
  const meta = changedAmount ?? (button ? statusMeta : checkMeta);
  // 자동 줄은 자동 확인된 뒤에도 시트에서 건너뜀·다른 금액으로 바꿈(20 W-02 5번, 2026-11-13)
  const open = (!done || !!line.auto) && !readOnly && !viewOnly;
  // 상태 줄은 체크한 줄도 시트로 ‘체크 풀기’(2026-11-19)
  const unlockable = button && done && !readOnly && !viewOnly;
  const canSheet = !!((open && (onOtherAmount || button)) || unlockable);
  const stateLabel = viewOnly
    ? copy.viewLabel(said, amount, line.state)
    : tone === 'done'
      ? copy.doneLabel(said, amount, canSheet)
      : tone === 'skipped'
        ? copy.skippedRowLabel(said, amount, canSheet)
        : tone === 'wait' && autoNote
          ? copy.waitLabel(said, amount, autoNote)
          : copy.goLabel(said, amount);
  const pick = (f: () => void) => () => {
    setSheet(false);
    f();
  };
  return (
    <>
      <TransferRow
        label={
          owner ? (
            <>
              <span className="hg-receipt__owner">{owner.tag}</span>
              {name}
            </>
          ) : (
            name
          )
        }
        amount={amount}
        done={shownDone}
        busy={!!pending}
        checkLabel={
          viewOnly
            ? copy.viewLabel(said, amount, line.state)
            : skipped && !pending
              ? copy.skippedLabel(said)
              : copy.checkLabel(said)
        }
        /* 2026-12-14 ADR 0014 결정 3(사용자 결정 ‘체크할 때마다 컨펌창’): 체크 칸을 눌러도 바로 저장하지 않고
           줄 시트(확인창)를 연다. 시트가 없는 자리(보기만·지난 사이클)에서만 예전처럼 바로 바뀐다 */
        onToggle={
          readOnly || viewOnly || early
            ? undefined
            : canSheet
              ? () => setSheet(true)
              : () => void toggle()
        }
        status={button ? { tone, ariaLabel: stateLabel, busy: !!pending, paper: true } : undefined}
        disabled={readOnly}
        viewOnly={viewOnly}
        meta={meta}
        lead={lead}
        keepCheck={keepCheck}
        justDone={justDone}
        changed={changed}
        auto={auto}
        onOpen={canSheet ? () => setSheet(true) : undefined}
      />
      {sheet && (
        <BottomSheet
          title={copy.lineSheet(name, amount)}
          // 2026-12-18 사용자 결정 “바텀시트 항목 이름 옆에 이모지 넣어 줘”: 줄 앞과 같은 칩 그림
          titleArt={lead}
          onClose={() => {
            setSheet(false);
            setOtherOpen(false);
          }}
          actions={
            otherOpen ? (
              <>
                <Button
                  block
                  variant="primary"
                  // 2026-12-18 사용자 결정 “다른 금액이라 해 놓고 계획 금액 그대로면 제재가 필요할 듯”
                  disabled={otherAmount === null || otherAmount === line.planned}
                  onClick={() => {
                    if (otherAmount === null || !onOtherAmount) return;
                    setSheet(false);
                    setOtherOpen(false);
                    setJustDone(true);
                    void onOtherAmount(otherAmount, otherNote.trim() || undefined);
                  }}
                >
                  {copy.ok}
                </Button>
                {/* 2026-12-18 사용자 결정 “이전으로 갈 수 있는 버튼도 있어야 할 듯” */}
                <Button block variant="secondary" onClick={() => setOtherOpen(false)}>
                  {copy.otherBack}
                </Button>
              </>
            ) : (
            <>
              {open && !done && (
                <Button block variant="primary" onClick={pick(() => void toggle())}>
                  {copy.sent}
                </Button>
              )}
              {unlockable && (
                <Button block variant="secondary" onClick={pick(() => void toggle())}>
                  {copy.uncheck}
                </Button>
              )}
              {open && onOtherAmount && (
                <Button
                  block
                  variant="secondary"
                  onClick={() => {
                    // 2026-12-18 사용자 결정 “기본값은 0원으로 하고 0원도 확인 가능하게”
                    setOtherAmount(0);
                    setOtherNote('');
                    setOtherOpen(true);
                  }}
                >
                  {copy.otherAmount}
                </Button>
              )}
              {/* 2026-12-18 사용자 결정 “‘이번 달은 건너뛸게요’ 기능 자체를 없애자”: 줄 시트에서 건너뛰기를 뺐다
                  (이미 건너뛴 줄은 그대로 보이고, 서버 상태값은 스키마 추가만 원칙대로 남겨 둔다) */}
              {/* 2026-12-18 사용자 결정 “상세 보기 제거 — 항목 수정·추가·삭제는 체크리스트에서 할 수 없고
                  템플릿에서만”: 줄 시트에서 저축·투자 상세(W-10)로 가던 글자 버튼을 없앴다 */}
            </>
            )
          }
        >
          {otherOpen ? (
            // 2026-12-18 사용자 결정: 화면을 넘기지 않고 이 시트에서 금액(필수)과 사유(선택)를 받는다
            <div className="hg-stack hg-stack--form">
              {/* 2026-12-18 사용자 결정 “계획한 금액 ~원은 그냥 제거해도 되겠다”: 계획 금액은 시트 제목이 말한다 */}
              <MoneyField
                label={copy.otherAmountLabel}
                value={otherAmount}
                onChange={setOtherAmount}
                // 2026-12-18 사용자 결정 “인풋창이랑 너무 멀다, 눈에 안 띔”: 칸 바로 아래 오류 글로
                error={otherAmount === line.planned ? copy.otherSame : undefined}
              />
              <Field
                label={copy.otherNoteLabel}
                value={otherNote}
                maxLength={40}
                autoComplete="off"
                placeholder={copy.otherNotePlaceholder}
                onChange={(e) => setOtherNote(e.target.value)}
              />
            </div>
          ) : (
            <>
              {/* 2026-12-18 사용자 결정 “계획된 돈이랑 다른 경우에는 체크 해제하기 바텀시트에도 내용 요약이
                  있으면 좋을 듯”: 계획과 얼마가 달랐는지와 적어 둔 사유를 먼저 보여 준다 */}
              {changedAmount && (
                <p className="hg-help">
                  {copy.doneSummary(money(line.planned, masked), amount)}
                  {lineNote(line) ? (
                    <>
                      <br />
                      {lineNote(line)}
                    </>
                  ) : null}
                </p>
              )}
              {/* 마지막 남은 줄이면 이 체크로 그 달 결산이 끝난다는 것을 먼저 알려 준다(2026-12-14 ADR 0014 결정 4) */}
              {last && !done ? <p className="hg-help">{copy.lastCheckNote}</p> : null}
            </>
          )}
        </BottomSheet>
      )}
    </>
  );
}

/** 오늘 기준 사이클 기간 “10.25 ~ 11.24” */
export const periodText = (start: string, end: string) =>
  copy.period(start.slice(5).replace('-', '.'), end.slice(5).replace('-', '.'));
export const isPast = (end: string) => end < todayKst();
