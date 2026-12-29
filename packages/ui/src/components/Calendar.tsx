import type { ReactNode } from 'react';
import type { DayTone } from '@sweetwo/core';
import { cx } from './cx';
import { Button } from './Button';
import { Icon } from './Icon';

// 캘린더 달력(docs/design/components/Calendar.md, 2026-11-24 K안, 한국 금융 앱 달력형):
// 머리 왼쪽 “11월 ⌄”(달 이름 + 아래 꺾쇠, 누르면 연·월 칸 시트, 2026-11-27 사용자 결정: 이전·다음 달 ‹ ›는 없앰) + 오른쪽 ‘오늘’(다른 달일 때만)
// → 요약 한 줄 → 요일 → 그 달 주만 → 손잡이(한 주로 접기).
// 칸: 높이가 모두 같고(그림이 없어도 줄이 흐트러지지 않음), 숫자 아래 20px 그림 칸(그림이 없으면 그리지 않음). 일정 있는 날 굵은 ink 숫자,
// 오늘 오렌지 숫자, 고른 날은 칸 전체를 덮는 회색 둥근 판, 공휴일 빨간 숫자. 다른 달 날짜는 비워 둠.
export interface CalDay {
  date: string;
  day: number;
  muted: boolean;
  /** 숫자 모양(core dayTone): 일정 있는 날 event, 지난 날 past, 그 밖 plain */
  tone: DayTone;
  /** 칸 그림(첫 일정 그림. 파일이 없으면 넣지 않음 → 그림 칸을 그리지 않음) */
  art?: ReactNode;
  /** 첫 일정 말고 더 있는 일정 수(“+1”) */
  more?: number;
  /** 공휴일(숫자 빨간 글자) */
  holiday?: boolean;
  /** 화면 읽기용(“10월 25일, 일정 2개”) */
  label: string;
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
/** 손잡이를 이만큼(px) 끌면 접거나 폄 */

export function Calendar({
  year,
  month,
  monthText,
  monthMenuLabel,
  onMonthMenu,
  summary,
  days,
  today,
  selected,
  onSelect,
  todayLabel,
  todayMark,
  onToday,
  onPrevMonth,
  onNextMonth,
  prevMonthLabel,
  nextMonthLabel,
  filter,
  children,
}: {
  year: number;
  month: number;
  /** 머리 달 이름(“12월”, 다른 해면 “2027년 2월”) */
  monthText: string;
  /** 달 이름 ⌄ 버튼 화면 읽기 이름(“2026년 12월, 달 고르기”) */
  monthMenuLabel: string;
  onMonthMenu: () => void;
  /** 머리 아래 요약 한 줄(없으면 줄 없음) */
  summary?: ReactNode;
  days: CalDay[];
  today: string;
  selected: string | null;
  onSelect: (date: string) => void;
  /** 오늘이 든 달이 아니면 ‘오늘’ */
  todayLabel?: string;
  /** 일정이 없는 오늘 칸에 보일 짧은 말(“오늘”, 2026-12-28) */
  todayMark?: string;
  onToday?: () => void;
  /** 머리 ‹ ›로 달 넘기기(2026-12-29 사용자 결정 “< >가 없어서 불편하긴 한 듯”) */
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  prevMonthLabel?: string;
  nextMonthLabel?: string;
  /** 한 주로 접음(고른 날이 든 주만) */
  /** 맨 위 보기 필터 */
  filter?: ReactNode;
  /** 달력 아래 */
  children?: ReactNode;
}) {
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) =>
    days.slice(i * 7, i * 7 + 7),
  );
  return (
    <section className={'hg-cal'} aria-label={`${year}년 ${month}월`}>
      {filter}
      <div className="hg-cal__head">
        <div className="hg-cal__nav">
          {/* 2026-12-29 사용자 결정 ‘12월 양옆으로 ‹ ›’ */}
          {onPrevMonth && (
            <button
              type="button"
              className="hg-cal__arrow"
              aria-label={prevMonthLabel}
              onClick={onPrevMonth}
            >
              <Icon name="chevron-left" size={16} />
            </button>
          )}
          <button
            type="button"
            className="hg-cal__month"
            aria-label={monthMenuLabel}
            aria-haspopup="dialog"
            onClick={onMonthMenu}
          >
            {/* 2026-12-29 사용자 결정 ‘아래 꺾쇠는 제거’: 달 이름만, 누르면 연·월 시트 */}
            <b aria-hidden="true">{monthText}</b>
          </button>
          {onNextMonth && (
            <button
              type="button"
              className="hg-cal__arrow"
              aria-label={nextMonthLabel}
              onClick={onNextMonth}
            >
              <Icon name="chevron-right" size={16} />
            </button>
          )}
        </div>
        {todayLabel && onToday && (
          <Button size="sm" className="hg-cal__today" onClick={onToday}>
            {todayLabel}
          </Button>
        )}
      </div>
      {summary && <p className="hg-cal__summary">{summary}</p>}
      <div className="hg-cal__dows" aria-hidden="true">
        {DOW.map((d) => (
          <span key={d} className="hg-cal__dow">
            {d}
          </span>
        ))}
      </div>
      <div className="hg-cal__grid" role="group" aria-label={`${year}-${month}`}>
        {weeks.map((w, i) => {
          const hidden = false;
          return (
            <div key={w[0]?.date ?? i} className={cx('hg-cal__week', hidden && 'is-hidden')}>
              <div className="hg-cal__weekin">
                {w.map((d) =>
                  // 다른 달 날짜는 비워 둠(대형 금융 앱처럼, 흐린 숫자는 대비가 모자람)
                  d.muted ? (
                    <span key={d.date} className="hg-cal__day is-muted" aria-hidden="true" />
                  ) : (
                    <button
                      key={d.date}
                      type="button"
                      className={cx(
                        'hg-cal__day',
                        `is-${d.tone}`,
                        d.holiday && 'is-holiday',
                        d.date === today && 'is-today',
                        // 2026-12-28 사용자 결정 ‘캘린더에서 눌림 표시 별로 필요 없지 않나’:
                        // 날짜를 누르면 바로 시트가 떠서 고른 날을 따로 칠하지 않는다
                      )}
                      aria-label={d.label}
                      aria-pressed={d.date === selected}
                      aria-current={d.date === today ? 'date' : undefined}
                      onClick={() => onSelect(d.date)}
                    >
                      <span className="hg-cal__num">{d.day}</span>
                      {d.art ? (
                        <span className="hg-cal__art" aria-hidden="true">
                          {d.art}
                          {!!d.more && <b>+{d.more}</b>}
                        </span>
                      ) : (
                        // 2026-12-28 사용자 결정 ‘오늘 지정된 일정이 없으면 캘린더에 투데이 표시’:
                        // 일정 그림이 없는 오늘 칸은 그 자리에 작은 ‘오늘’
                        d.date === today &&
                        todayMark && (
                          <span className="hg-cal__todaymark" aria-hidden="true">
                            {todayMark}
                          </span>
                        )
                      )}
                    </button>
                  ),
                )}
              </div>
            </div>
          );
        })}
      </div>
      {/* 2026-12-28 사용자 결정 ‘캘린더 날짜들 아래에 가로선 버튼 없애 줘’: 한 주로 접는 손잡이는 없앴다 */}
      {children}
    </section>
  );
}
