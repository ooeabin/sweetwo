import { Illustration } from '@sweetwo/ui';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadErrorCard, MainFrame } from '../frame';
import { copy } from './copy';

export type CalFilter = 'all' | 'care' | 'money';
const FILTER_KEY = 'sweetwo.cal-filter';
const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 기억 못 해도 됨 */
  }
};
/** 보기 필터(12번): 목록·달력 공통, 기본 전체, 마지막 선택 기억 */
export function useCalFilter() {
  const [f, setF] = useState<CalFilter>(() => {
    const v = read(FILTER_KEY);
    return v === 'care' || v === 'money' ? v : 'all';
  });
  return [
    f,
    (x: CalFilter) => {
      setF(x);
      write(FILTER_KEY, x);
    },
  ] as const;
}

// 캘린더 메뉴 틀(24 Y-04 1~3번, 2026-11-17 첫 화면이 달력 Y-04, 예전 일정 목록 Y-01은 없앰).
// 제목 “달력” + 오른쪽 ‘+ 일정 추가’(넓은 창만) + 보기 필터 밑줄 탭 → Y-07. 좁은 창 ‘+ 일정 추가’는 ‘다가오는 일정’ 머리 오른쪽(upcoming.tsx, 2026-11-24 K안).
// 예전 이번 주 띠(WeekStrip)와 ‘달력 ›’ 링크는 없앰(달력이 첫 화면이라 겹침)
export function CalendarFrame({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  const money = (withText: boolean) => (
    /* 2026-12-28 사용자 결정 ‘w 동전 라인 아이콘으로’: 한 색 선으로 그린 ₩ 동전(테두리 없는 버튼) */
    <button
      type="button"
      className={withText ? 'hg-cal__moneybtn hg-cal__moneybtn--text' : 'hg-cal__moneybtn'}
      aria-label={copy.moneyList}
      onClick={() => nav('/calendar/money')}
    >
      <Illustration name="coin-won" />
      {/* 2026-12-29 사용자 결정: 좁은 창 머리 오른쪽은 동전 옆에 “금융 일정” 글자(가운데 제목·누름칸 44 그대로) */}
      {withText && copy.moneyTitle}
    </button>
  );
  // 좁은 창은 머리 오른쪽(narrowAction), 넓은 창은 제목 줄 — 둘이 같이 보이지 않게 한쪽만
  const wideMoney = <span className="hg-wide-only">{money(false)}</span>;
  return (
    <MainFrame
      current="calendar"
      page={{
        title: copy.monthTitle, // 제목 = 서랍 줄 이름 ‘달력’(2026-11-18)
        // 2026-12-28 사용자 결정 “전체·일정·금융 일정 탭 제거하고 금융 일정은 헤더 오른쪽 아이콘 버튼으로”:
        // 거르는 탭을 없애고(달력은 모든 일정을 보여 준다) 금융 일정은 따로 목록 화면에서 본다
        actions: wideMoney,
      }}
      narrowAction={money(true)}
      columns={[<div key="c" className="hg-stack">{children}</div>]}
    />
  );
}

/**
 * 못 불러옴(13 공통 상태 7번, 2026-11-12 QA 9구간 S9-02): “잠시 문제가 생겼어요” / “다시 시도해 주세요” + ‘다시 시도’.
 * Y-04 본문 자리, Y-05 머리 아래(목록으로 튕기지 않음). 저금(W-10 SavingLoadError)과 같은 카드
 */
export function CalendarLoadError({ onRetry }: { onRetry: () => void }) {
  return <LoadErrorCard onRetry={onRetry} />;
}
