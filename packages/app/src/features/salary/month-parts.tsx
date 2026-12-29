import type { PayChecklist, PayCheckLine } from '@sweetwo/api';
import { formatMonthDay, monthProgress, type MonthProgress } from '@sweetwo/core';
import { useState, type ReactNode } from 'react';
import { track } from '../../shared/analytics';
import { money } from '../../shared/mask';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { shareReceipt, type ReceiptImageModel } from './receipt-image';

// W-01 ↔ W-02 잇기(docs/spec/20-salary-plan.md W-02 1번, 2026-11-09).
// MonthBar: W-02 머리 진행 막대 하나(확인한 줄 수 ÷ 줄 수, 2026-11-15 3차 검토: 범례 없는 3색 막대 대신) + “확인한 금액 142만 원 / 342만 원”.
// 다 끝난 달은 그 아래 굵은 한 줄 + ‘공유하기’(2026-11-12 W-02 끝 화면과 달 결과 카드 1b 대신, 사용자 결정 A)

type Person = { id: string; nickname: string | null; monthly_income: number | null };

/** 체크리스트 주인의 수입(각자 = 그 사람 실수령, 합쳐서 = 두 사람 합). 지금 프로필 값 */
export function incomeOf(owner: string | null, me: Person, partner: Person | null | undefined) {
  if (owner === null) return (me.monthly_income ?? 0) + (partner?.monthly_income ?? 0);
  const who = owner === me.id ? me : partner;
  return who?.monthly_income ?? 0;
}

const partsOf = (p: MonthProgress) => [
  { kind: 'saving' as const, percent: p.ratio.saving, fill: p.fill.saving },
  { kind: 'spend' as const, percent: p.ratio.spend, fill: p.fill.spend },
  { kind: 'free' as const, percent: p.ratio.free ?? 0 },
];

/** 공유 이미지 재료(달 결과, W-01과 같은 canvas) */
export type MonthShare = {
  /** 받은 날(기간 시작, 영업일 당김 반영) */
  received: string;
  people: { id: string; name: string; starter: boolean }[];
  nameOf: (l: PayCheckLine) => string;
  whose: 'self' | 'partner' | 'joint';
  screen: 'checklist' | 'past';
};

/**
 * W-02 ‘공유하기’ 글자 버튼(다 확인 상태, 달 결과 이미지, W-01 영수증 공유와 같은 canvas). 분석 `month_result_shared`
 */
export function ShareLink({
  list,
  income,
  masked,
  share,
}: {
  list: PayChecklist;
  income: number;
  masked: boolean;
  share: MonthShare;
}) {
  const p = monthProgress({ income, lines: list.pay_check_line });
  const [sharing, setSharing] = useState(false);
  const run = async () => {
    if (sharing) return;
    setSharing(true);
    const props = { masked, whose: share.whose, screen: share.screen, skipped: p.done - p.checked };
    try {
      const r = await shareReceipt(
        monthImage(list, income, masked, share, p),
        copy.monthImageName(list.cycle_start.slice(0, 7)),
      );
      track('month_result_shared', { result: r, ...props });
      if (r === 'downloaded') toast(copy.imageSaved);
    } catch {
      track('month_result_shared', { result: 'failed', ...props });
      toast(copy.failed);
    } finally {
      setSharing(false);
    }
  };
  return (
    <button
      type="button"
      className="hg-btn hg-btn--link"
      aria-busy={sharing || undefined}
      onClick={() => void run()}
    >
      {copy.share}
    </button>
  );
}

/** 날짜, 월급 금액, 첫 월급날 안내 또는 날짜 없는 사람의 기간 수입 막대. */
export function MonthHero({
  pill,
  amountLabel,
  readOnlyLabel,
  month,
  amount,
  action,
  meta,
  bar,
}: {
  pill?: ReactNode;
  amountLabel?: string;
  readOnlyLabel?: string;
  /**
   * 큰 금액 앞 작은 달 이름(2026-12-18 사용자 결정 “날짜 알약 제거하고 금액 앞에 작은 글씨로 12월만 적자”).
   * 지난 사이클이 더 있으면 ⌄가 달린 버튼으로 준다
   */
  month?: ReactNode;
  /** 금액 줄 오른쪽 끝 버튼(지난 사이클 고르기 ⌄, 2026-12-18) */
  action?: ReactNode;
  amount?: string;
  meta?: ReactNode;
  /** 날짜 없는 사람의 기간 수입 막대(0~100) */
  bar?: number;
}) {
  return (
    <section className="hg-w02hero">
      {pill}
      {(month || amount || action) && (
        <div className="hg-w02hero__amtrow">
          {month}
          {amount && amountLabel && <span className="hg-sr">{amountLabel}</span>}
          {amount && <p className="hg-w02hero__amt">{amount}</p>}
          {amount && readOnlyLabel && <span className="hg-w02hero__readonly">{readOnlyLabel}</span>}
          {action}
        </div>
      )}
      {meta && <p className="hg-w02hero__meta">{meta}</p>}
      {bar !== undefined && (
        <span className="hg-w02hero__bar" aria-hidden="true">
          <i style={{ width: `${Math.max(0, Math.min(100, bar))}%` }} />
        </span>
      )}
    </section>
  );
}
/**
 * 달 결과 공유 이미지(W-01 영수증과 같은 canvas): 머리 = 달 이름 + 수입 + “10월 25일 받음”, 진행 막대,
 * 저금·지출 묶음(실제 보낸 금액, 다른 금액이면 “계획 80만 원”, ‘못 함’은 “못 함”이고 합에서 뺌), 합계 ‘체크한 금액’ + ‘여유 자금’
 */
function monthImage(
  list: PayChecklist,
  income: number,
  masked: boolean,
  share: MonthShare,
  p: MonthProgress,
): ReceiptImageModel {
  const won = (v: number) => money(v, masked);
  const rowOf = (l: PayCheckLine) => {
    const name = share.nameOf(l);
    if (l.state !== 'checked') return { name, amount: copy.skippedShort, muted: true };
    const sent = l.actual ?? l.planned;
    return {
      name,
      amount: won(sent),
      sub: sent !== l.planned ? copy.planned(won(l.planned)) : undefined,
    };
  };
  const sections = [
    {
      title: copy.savingGroup,
      subtotal: won(p.savingSent),
      ls: list.pay_check_line.filter((l) => l.kind === 'saving'),
    },
    {
      title: copy.spendGroup,
      subtotal: won(p.spendSent),
      ls: list.pay_check_line.filter((l) => l.kind !== 'saving'),
    },
  ].filter((x) => x.ls.length > 0);
  return {
    people: share.people.map((x) => ({ no: x.starter ? 1 : 2, name: x.name })),
    title: copy.cycleOf(list.cycle_start),
    amount: won(income),
    sub: copy.received(formatMonthDay(share.received)),
    bar: partsOf(p),
    progress: true,
    legend: [],
    sections: sections.map((x) => ({
      title: x.title,
      subtotal: x.subtotal,
      rows: x.ls.map(rowOf),
    })),
    totals: [
      { label: copy.sentTotal, amount: won(p.sent) },
      p.left >= 0
        ? { label: copy.leftoverLabel, amount: won(p.left), strong: true }
        : {
            label: copy.leftoverLabel,
            amount: copy.short(won(-p.left)),
            strong: true,
            short: true,
          },
    ],
  };
}
