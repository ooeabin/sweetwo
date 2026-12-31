import { useQueryClient } from '@tanstack/react-query';
import { qk, trashCareDay } from '@sweetwo/api';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { toast } from '../../../shared/toast';
import type { CareDay } from '@sweetwo/api';
import {
  careArtKey,
  dayArt,
  dayTone,
  formatSlashDow,
  holidayArtKey,
  holidayStreakArtKey,
  holidayStreaks,
  moneyArtKey,
  monthGrid,
  scheduleArtKey,
  scheduleItems,
  streakOn,
  streakSpan,
  withStreakArt,
} from '@sweetwo/core';
import {
  Band,
  BottomSheet,
  Button,
  type CalDay,
  Calendar,
  Illustration,
  Lead,
  ListRow,
  Menu,
  MonthSheet,
  hasIllustration,
} from '@sweetwo/ui';
import { useState, type ReactNode } from 'react';
import { DOW, copy } from '../copy';
import { useCarerDot } from '../carer-dot';
import { moneyLine, useCalendarData } from '../data';
import { money as won, useMask } from '../../../shared/mask';
import { SkelBody } from '../../frame';
import { CalendarFrame, CalendarLoadError } from '../frame';
import { UpcomingSection } from '../upcoming';
import { CareAddSheet } from '../care-add-sheet';

const ymd = (s: string) => s.split('-').map(Number) as [number, number, number];
const ymText = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

// 보던 달, 고른 날, 한 주로 접은 상태(앱을 쓰는 동안만 기억, 날이 바뀌면 오늘로·펼침으로)
let lastView: { today: string; ym: [number, number]; selected: string; folded: boolean } | null =
  null;

/** 그림 키 → 그림(파일이 아직 없으면 null: 그림 칸·줄 앞 칸을 그리지 않음, Illustrations 숨김 규칙) */
const artOf = (key: string | null) =>
  key && hasIllustration(key) ? <Illustration name={key} className="hg-cal__img" /> : null;
/** 줄 앞 칸(Lead): 그림이 있을 때만 */
const leadOfKey = (key: string | null) => {
  const art = artOf(key);
  return art ? <Lead art={art} /> : undefined;
};

// Y-04 달력(24 Y-04, 2026-11-17부터 캘린더 첫 화면. 예전 Y-01 일정 목록 본문은 달력 아래 ‘다가오는 일정’(upcoming.tsx)으로).
// 2026-11-24 K안(한국 금융 앱 달력형): 머리 “12월 ⌄” + ‘오늘’(2026-11-27 사용자 결정: 달 이름 ⌄ = 연·월 칸 시트, 이전·다음 달 ‹ › 없음) + 요약 한 줄 “경조사 3개(85만 원 예상)”, 모든 칸 높이 같음 + 숫자 아래 20px 그림 칸(그림 없으면 안 그림),
// 일정 있는 날 굵은 숫자, 고른 날 회색 둥근 판, 손잡이로 한 주로 접기. 칸 안 짧은 이름 글자와 확인 목록 안내 띠는 없앰(안내는 고른 날 줄·다가오는 일정 줄로만).
// 아래는 8px 띠 + 고른 날 머리(“12월 14일 월요일” + 음력) + 일정 줄, 빈 날을 누르면 그 날 시트가 바로 입력 상태로(2026-12-28, 전체 화면 Y-07은 2026-12-31 없앰).
export function Y04Calendar() {
  const d = useCalendarData();
  const [ty, tm] = ymd(d.today);
  // 2026-11-04 일정을 보고 돌아와도 보던 달과 고른 날 그대로(앱을 쓰는 동안만, 날이 바뀌면 오늘로).
  // 2026-12-28 사용자 결정 ‘캘린더 날짜들 아래 가로선 버튼 없애 줘’: 한 주로 접기는 없앴다
  const kept = lastView?.today === d.today ? lastView : null;
  const [ym, setYmRaw] = useState<[number, number]>(kept?.ym ?? [ty, tm]);
  const [selected, setSelectedRaw] = useState<string>(kept?.selected ?? d.today);
  const [sheet, setSheet] = useState(false);
  /** 날짜를 눌러 연 ‘그 날 일정’ 시트(2026-12-28) */
  const [dayOpen, setDayOpen] = useState(false);
  /** 그 날에 일정을 넣는 시트(2026-12-28 사용자 결정 ‘일자를 누르면 바텀 시트로’) */
  const [addOpen, setAddOpen] = useState(false);
  /** 넣는 시트가 그 날 시트에서 열렸는지(그러면 아래 ‘이전’으로 돌아간다, 2026-12-28) */
  const [backToDay, setBackToDay] = useState(false);
  /** 고치는 일정(날짜 시트에서 줄을 누르면, 2026-12-28) */
  const [editing, setEditing] = useState<CareDay | null>(null);
  const qc = useQueryClient();
  // 2026-12-04 ‘확인창 기준’: 지우기는 늘 확인창(휴지통)
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeTrashBody });
  const keep = (p: Partial<NonNullable<typeof lastView>>) => {
    lastView = {
      today: d.today,
      ym: lastView?.today === d.today ? lastView.ym : ym,
      selected: lastView?.today === d.today ? lastView.selected : selected,
      folded: false,
      ...p,
    };
  };
  const setYm = (v: [number, number]) => {
    setYmRaw(v);
    keep({ ym: v });
  };
  const setSelected = (v: string) => {
    setSelectedRaw(v);
    keep({ selected: v });
  };
  const { masked } = useMask();
  const carerDot = useCarerDot();
  const frame = (children: ReactNode) => <CalendarFrame>{children}</CalendarFrame>;
  if (d.failed) return frame(<CalendarLoadError onRetry={d.retry} />);
  if (d.loading) return frame(<SkelBody shape="calendar" />);

  const [y, m] = ym;
  const moneyOf = (date: string) => {
    const [cy, cm] = ymd(date);
    return d.monthOf(cy, cm).dates.filter((x) => x.date === date);
  };
  const caresOn = (date: string) => {
    const [cy, cm] = ymd(date);
    return d.caresOf(cy, cm).filter((x) => x.date === date);
  };
  // 그 달 주만(다음 달만 있는 마지막 주는 뺌)
  const streaks = holidayStreaks(d.holidayList);
  const cells = monthGrid(y, m);
  const weeks = Array.from({ length: 6 }, (_, i) => cells.slice(i * 7, i * 7 + 7)).filter((w) =>
    w.some((c) => !c.muted),
  );
  const grid: CalDay[] = weeks.flat().map((c) => {
    const cs = caresOn(c.date);
    // 확인 목록 안내는 일정 칸 표시에서 뺌(고른 날 줄·다가오는 일정 줄로만, 2026-11-24 K안)
    const ms = moneyOf(c.date).filter((x) => x.kind !== 'review');
    const [, cm, cd] = ymd(c.date);
    const hol = d.holidayOf(c.date);
    // 첫 일정 그림 + ‘+n’(경조사가 먼저, 금융 일정 다음). 파일이 없으면 그림 칸을 그리지 않음
    // 연휴(설·추석 포함 이어진 공휴일)의 모든 날은 연휴 그림이 첫 그림, 다른 일정은 “+n”(그림 파일이 없으면 연휴 그림 없이 지금처럼)
    const streak = streakOn(streaks, c.date);
    const streakKey = streak ? holidayStreakArtKey(streak.kind) : null;
    // 2026-12-28 사용자 결정 ‘공휴일들에도 어울리는 아이콘으로 기본 표시, 다른 일정이 등록되면 그걸로’ +
    // 같은 날 ‘성탄절에 왜 태극기가 들어가냐’: 나라 상징 말고 ‘쉬는 날’ 표시를 쓴다
    const own = [...cs.map((x) => careArtKey(x.care)), ...ms.map((x) => moneyArtKey(x.kind))].map(
      (k) => (k && hasIllustration(k) ? k : null),
    );
    // 공휴일 이름에 맞는 그림(성탄절 트리, 어린이날 풍선 …). 그 날 다른 일정이 있으면 그 그림이 먼저다
    const holArt = hol ? holidayArtKey(hol.name) : null;
    const streakArt = streakKey && hasIllustration(streakKey) ? streakKey : null;
    // 연휴 그림이 그 날 공휴일 그림을 대신한다(2026-12-29 2차 점검: 설날 칸에 떡국 + “+1”이 뜨던 것 — 같은 공휴일을 두 번 세지 않는다)
    const holKey = holArt && !own.length && !streakArt && hasIllustration(holArt) ? [holArt] : [];
    const keys = withStreakArt(own.length ? own : holKey, streakArt);
    const art = c.muted ? null : dayArt(keys);
    return {
      date: c.date,
      day: c.day,
      muted: c.muted,
      tone: dayTone(c.date, d.today, cs.length + ms.length),
      art: art ? artOf(art.first) : undefined,
      more: art?.more,
      // 2026-12-29: 기념일(어버이날 등)은 쉬는 날이 아니라 빨간 숫자로 칠하지 않는다
      holiday: !!hol && hol.kind !== 'anniversary',
      label: copy.dayLabel(cm, cd, moneyOf(c.date).length + cs.length, hol?.name),
    };
  });
  const goMonth = (ny: number, nm: number) => {
    setYm([ny, nm]);
    // 오늘이 든 달이면 오늘, 아니면 그 달 1일을 고름
    setSelected(ny === ty && nm === tm ? d.today : `${ymText(ny, nm)}-01`);
  };

  // 2026-12-28 사용자 결정 ‘(달 요약 줄) 없어도 될 듯’: 달 머리 아래 “일정 n개” 줄은 없앴다
  /**
   * 고른 날 일정 줄들(공휴일·기념일, 경조사, 금융 일정).
   * 2026-12-31 사용자 결정 ‘칸에 보이는 모든 일정이 다가오는 일정에도’: 종류 집합과 순서는 core `scheduleItems` 한 곳
   * (다가오는 일정 upcoming.tsx와 같은 함수. 하루라 연휴는 묶지 않고 그 날 공휴일 줄 + 연휴 보조)
   */
  const items = (date: string) => {
    const list = scheduleItems({
      from: date,
      to: date,
      cares: caresOn(date),
      money: moneyOf(date),
      holidays: d.holidayList,
      streaks,
    });
    // 시트의 가장 마지막 줄만 메뉴를 위로(2026-12-29 ‘아래 주 버튼과 겹치니까’)
    const lastIndex = list.length - 1;
    /**
     * 2026-12-28 사용자 결정 “월 수입날 월 수입 페이지로 이동하고 이런 거 다 없애자, 그냥 일정만 보여 주는 용도”
     * + “› 연결되는 거 다 빼라” + “월 수입날 확인 목록 일정도 제거(기능 자체를 아예 제거)”:
     * 달력의 줄은 아무 데도 가지 않고, 확인 목록 안내 일정은 아예 만들지 않는다.
     * 고치고 지우는 일은 날짜 시트에서 한다
     */
    const rows: ReactNode[] = list.map((item, i) => {
      // 같은 날 같은 이름 경조사(설날 등)가 있으면 공휴일 줄은 숨김(core가 거름, 2026-11-24 구역 4)
      if (item.kind === 'holiday') {
        const hol = item.holiday;
        const st = item.streak;
        return (
          <ListRow
            key={`hol-${hol.date}-${hol.name}`}
            // 2026-12-28 사용자 지적 ‘바텀 모달에서 이모지 안 보이는 경우가 있음’: 공휴일 줄에도 그 공휴일 그림
            lead={leadOfKey(scheduleArtKey(item))}
            label={hol.name}
            sub={
              hol.kind === 'anniversary'
                ? copy.anniversary
                : st
                  ? copy.holidayStreak(streakSpan(st))
                  : copy.holiday
            }
            chevron={false}
          />
        );
      }
      if (item.kind === 'money') {
        return (
          <ListRow
            key={`${item.money.kind}-${i}`}
            lead={leadOfKey(scheduleArtKey(item))}
            label={moneyLine(item.money).label}
            // 2026-12-28 사용자 결정 ‘쓸데없는 문구는 다 빼 줘’(앞당긴 까닭 등)
            sub={undefined}
            chevron={false}
          />
        );
      }
      // 하루 범위에서는 연휴를 묶지 않으니 'streak'는 오지 않는다(공휴일 줄이 연휴 보조를 단다)
      if (item.kind !== 'care') return null;
      const care = item.care;
      const lastRow = i === lastIndex;
      return (
        // 2026-12-28 사용자 결정 ‘여기서 일정 지우기 할 수 있는 아이콘 버튼 하나’:
        // 줄(누르면 고치기) 옆에 휴지통 버튼을 따로 둔다(버튼 안에 버튼을 넣지 않게 나란히)
        <div key={care.id} className="hg-row hg-cal__dayrow">
          <ListRow
            lead={leadOfKey(scheduleArtKey(item))}
            label={care.name}
            sub={care.budget > 0 ? copy.memoAmount(won(care.budget, masked)) : undefined}
            // 2026-12-28 사용자 결정 ‘파트너 일정인지 내 일정인지 구분’: 한 사람 일정이면 그 사람 사진
            value={carerDot(care)}
            onClick={() => {
              setDayOpen(false);
              setEditing(care);
            }}
            chevron={false}
          />
          {/* 2026-12-29 사용자 결정 ‘⋯ 메뉴로 바꾸기’ + ‘수정하기도 메뉴 안에’: 늘 보이던 ✕ 대신 ⋯ → ‘고치기’ / ‘지우기’.
              다른 ⋯ 메뉴(템플릿 보관함)와 같은 모양 — 아이콘 없이 글자만, 지우기는 맨 아래 빨강. 확인창은 그대로 */}
          <Menu
            label={copy.menuOf(care.name)}
            dropUp={lastRow}
            actions={[
              {
                label: copy.menuEdit,
                onSelect: () => {
                  setDayOpen(false);
                  setEditing(care);
                },
              },
              {
                label: copy.remove,
                danger: true,
                onSelect: () =>
                  removeAsk.ask(care.name, () => {
                    void (async () => {
                      try {
                        await trashCareDay(care.id);
                        await qc.invalidateQueries({ queryKey: qk.careDays });
                        toast(copy.removed);
                        setDayOpen(false);
                      } catch {
                        toast(copy.loadFailed);
                      }
                    })();
                  }),
              },
            ]}
          />
        </div>
      );
    });
    return rows;
  };
  const [, sm, sd] = ymd(selected);
  const dow = DOW[new Date(`${selected}T00:00:00Z`).getUTCDay()] ?? '';
  const rows = items(selected);

  return frame(
    <>
      {/* 2026-12-28 사용자 결정 ‘경조사·선물 기록 개념 다 없애기’: 기록할 날 띠도 없앴다 */}
      <Calendar
        year={y}
        month={m}
        monthText={y !== ty ? copy.monthTextYear(y, m) : copy.monthLabel(m)}
        monthMenuLabel={copy.monthMenu(y, m)}
        onMonthMenu={() => setSheet(true)}
        days={grid}
        today={d.today}
        selected={selected}
        /* 2026-12-28 사용자 결정 “일정 추가는 버튼 따로 두지 말고 캘린더에 일자 클릭하면 추가되는 팝업”:
           ‘+ 일정 추가’ 줄은 없애고, **고른 날을 한 번 더 누르면** 그 날짜로 일정 추가를 연다
           (처음 누름은 그 날 일정 보기 그대로. 어떻게 추가하는지는 빈 날 안내 줄이 알려 준다) */
        /* 2026-12-28 사용자 결정 “더블탭이 아니라 한 번 클릭으로 추가 + 상세 일정 보여 주기” +
           “일정이 없는 날을 클릭하면 바로 일정 추가 화면이 보이는 게 효율적”:
           일정이 있는 날은 그 날 일정 시트, **비어 있는 날은 바로 일정 추가**(화면 아래 고른 날 영역은 없앴다) */
        onSelect={(v) => {
          setSelected(v);
          // 일정이 없는 날은 바로 넣는 시트, 있는 날은 그 날 일정 시트(2026-12-28)
          if (!items(v).length) {
            setBackToDay(false);
            setAddOpen(true);
            return;
          }
          setDayOpen(true);
        }}
        // 2026-12-28 사용자 결정 ‘여기도 이번 달으로 통일하자 문구’(금융 일정 목록과 같은 말)
        onPrevMonth={() => goMonth(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1)}
        onNextMonth={() => goMonth(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1)}
        prevMonthLabel={copy.prevMonth}
        nextMonthLabel={copy.nextMonth}
        todayLabel={y !== ty || m !== tm ? copy.thisMonth : undefined}
        todayMark={copy.todayMark}
        onToday={() => {
          setYm([ty, tm]);
          setSelected(d.today);
        }}
      />
      {sheet && (
        <MonthSheet
          title={copy.monthSheetTitle}
          year={y}
          month={m}
          minYear={ty - 10}
          maxYear={ty + 10}
          closeLabel={copy.back}
          onClose={() => setSheet(false)}
          onDone={(ny, nm) => {
            setSheet(false);
            goMonth(ny, nm);
          }}
        />
      )}
      <Band />
      {/* 2026-12-28 사용자 결정 ‘오늘 일정 그냥 다가오는 일정이랑 동일하게 보여 주자’: 따로 두지 않는다 */}
      <UpcomingSection d={d} />
      {removeAsk.modal}
      {addOpen && (
        <CareAddSheet
          date={selected}
          // 2026-12-30 승인 시안: 보이는 제목은 “10/20(화)”(core formatSlashDow), 읽기 이름은 긴 꼴
          title={formatSlashDow(selected)}
          titleLabel={copy.agendaDay(sm, sd, dow)}
          onClose={() => setAddOpen(false)}
          // 그 날 시트에서 들어왔을 때만 ‘이전’(빈 날을 눌러 바로 열린 시트는 돌아갈 곳이 없다)
          onBack={
            backToDay
              ? () => {
                  setAddOpen(false);
                  setDayOpen(true);
                }
              : undefined
          }
        />
      )}
      {editing && (
        <CareAddSheet
          date={selected}
          // 2026-12-28 사용자 결정 ‘제목과 인풋 둘 중에 하나만’: 이름은 입력 칸에 있으니 제목은 그 날
          title={formatSlashDow(selected)}
          titleLabel={copy.agendaDay(sm, sd, dow)}
          care={editing}
          onClose={() => setEditing(null)}
          onBack={() => {
            setEditing(null);
            setDayOpen(true);
          }}
        />
      )}
      {dayOpen && (
        <BottomSheet
          title={formatSlashDow(selected)}
          titleLabel={copy.agendaDay(sm, sd, dow)}
          closeLabel={copy.back}
          onClose={() => setDayOpen(false)}
          actions={
            <Button
              variant="primary"
              block
              onClick={() => {
                setDayOpen(false);
                setBackToDay(true);
                setAddOpen(true);
              }}
            >
              {copy.addSchedule}
            </Button>
          }
        >
          <section className="hg-cal__agenda" aria-label={copy.agendaDay(sm, sd, dow)}>
            {/* 2026-12-28 사용자 결정 ‘음력 날짜는 아무 데도 보여 줄 필요 없을 듯’ */}
            <div className="hg-list hg-list--plain">
              {rows.length ? (
                rows
              ) : (
                // 2026-12-28 사용자 결정 ‘이 날은 일정이 없어요는 영역 가운데로’
                <p className="hg-help hg-cal__agendaempty">{copy.agendaEmpty}</p>
              )}
            </div>
          </section>
        </BottomSheet>
      )}
    </>,
  );
}
