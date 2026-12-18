import type { PayCheckLine } from '@sweetwo/api';
import { formatDot2, kstDateOf, todayKst } from '@sweetwo/core';
import { BottomSheet, Button, TransferRow } from '@sweetwo/ui';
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
  onOther,
  onSkip,
  onItem,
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
  onOther?: () => void;
  /** W-05 ‘이번 달은 못 했어요’ */
  onSkip?: () => void;
  /** 저금 줄 시트 ‘저금 보기’(W-10) */
  onItem?: () => void;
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
  const meta = button ? statusMeta : checkMeta;
  // 자동 줄은 자동 확인된 뒤에도 시트에서 건너뜀·다른 금액으로 바꿈(20 W-02 5번, 2026-11-13)
  const open = (!done || !!line.auto) && !readOnly && !viewOnly;
  // 상태 줄은 체크한 줄도 시트로 ‘체크 풀기’(2026-11-19)
  const unlockable = button && done && !readOnly && !viewOnly;
  const canSheet = !!((open && (onOther || onSkip || button)) || onItem || unlockable);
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
        changed={changed}
        auto={auto}
        onOpen={canSheet ? () => setSheet(true) : undefined}
      />
      {sheet && (
        <BottomSheet
          title={copy.lineSheet(name, amount)}
          onClose={() => setSheet(false)}
          actions={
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
              {open && onOther && (
                <Button block variant="secondary" onClick={pick(onOther)}>
                  {copy.otherAmount}
                </Button>
              )}
              {open && !skipped && onSkip && (
                <Button block variant="link" className="hg-btn--quiet" onClick={pick(onSkip)}>
                  {copy.skipThis}
                </Button>
              )}
              {/* 저금 보기는 글자 버튼(2026-11-12 S6-15, 20 W-02 6번) */}
              {onItem && (
                <Button block variant="link" onClick={pick(onItem)}>
                  {copy.seeItem}
                </Button>
              )}
            </>
          }
        >
          {/* 마지막 남은 줄이면 이 체크로 그 달 결산이 끝난다는 것을 먼저 알려 준다(2026-12-14 ADR 0014 결정 4) */}
          {last && !done ? <p className="hg-help">{copy.lastCheckNote}</p> : null}
        </BottomSheet>
      )}
    </>
  );
}

/** 오늘 기준 사이클 기간 “10.25 ~ 11.24” */
export const periodText = (start: string, end: string) =>
  copy.period(start.slice(5).replace('-', '.'), end.slice(5).replace('-', '.'));
export const isPast = (end: string) => end < todayKst();
