import {
  careArtKey,
  dday,
  formatDateWeekday,
  moneyArtKey,
  withinDays,
  type MoneyDate,
} from '@sweetwo/core';
import {
  Illustration,
  Lead,
  ListRow,
  SectionHeader,
  hasIllustration,
} from '@sweetwo/ui';
import { money as won, useMask } from '../../shared/mask';
import { copy } from './copy';
import type { ReactNode } from 'react';
import { useCarerDot } from './carer-dot';
import { moneyLine, type useCalendarData } from './data';

// Y-04 달력 아래 ‘다가오는 일정’ 묶음(24 Y-04 5번, 2026-11-17): 예전 Y-01 일정 목록 본문을 달력으로 옮김.
// 60일 안 경조사 + 금융 일정을 날짜순 가까운 다섯 줄로. 2026-12-29부터 달 머리 대신 날짜별 묶음:
// 머리 왼쪽 날짜·요일 + 오른쪽 D-day 한 번, 줄은 그림 + 이름 + 금액(있을 때만) + 주인 사진. 읽기만 한다.
type CalData = ReturnType<typeof useCalendarData>;

export function UpcomingSection({ d }: { d: CalData }) {
  const { masked } = useMask();
  const carerDot = useCarerDot();
  const m = (x: number) => won(x, masked);

  const [y, mo] = d.today.split('-').map(Number) as [number, number];
  const months: [number, number][] = [0, 1, 2].map((n) => {
    const t = y * 12 + (mo - 1) + n;
    return [Math.floor(t / 12), (t % 12) + 1];
  });
  const money: MoneyDate[] = months
    .flatMap(([yy, mm]) => d.monthOf(yy, mm).dates)
    // 2026-12-28 사용자 결정 ‘월 수입날 확인 목록 일정도 제거(기능 자체를 아예 제거)’
    .filter((x) => x.kind !== 'review' && withinDays(d.today, x.date, 60));
  const soon = d.upcoming.filter((x) => withinDays(d.today, x.date, 60));

  // 경조사와 금융 일정을 날짜순 한 목록으로
  type Row = {
    key: string;
    date: string;
    label: string;
    /** 줄 아래 금액(금액을 메모한 경조사만). 날짜는 묶음 머리가 말한다(2026-12-29) */
    sub?: string;
    /** 줄 앞 그림 키(core calendar-view 표, 2026-11-24 K안). 그림 파일이 없으면 앞 칸을 그리지 않음 */
    art: string | null;
    /** 한 사람 일정이면 그 사람 프로필 사진(2026-12-28 ‘누구 일정인지 구분’) */
    who?: ReactNode;
    /** 2026-12-28 사용자 결정 ‘다가오는 일정에서 경로 없애기’: 어떤 줄도 누르지 않는다 */
  };
  const rows: Row[] = [
    ...soon.map((x) => ({
          key: `c-${x.care.id}`,
          date: x.date,
          label: x.care.name,
          // 2026-12-29 사용자 결정 ‘날짜별 묶음’: 날짜는 묶음 머리로 올리고 줄 아래는 금액만(있을 때만)
          sub: x.care.budget > 0 ? m(x.care.budget) : undefined,
          art: careArtKey(x.care),
          who: carerDot(x.care),
        })),
    ...money.map((x, i) => {
          const l = moneyLine(x);
          return {
            key: `m-${x.date}-${x.kind}-${i}`,
            date: x.date,
            label: l.label,
            // 2026-12-28 사용자 결정 ‘이런 쓸데없는 문구는 다 빼 줘’: 앞당긴 까닭 같은 설명은 두지 않는다
            art: moneyArtKey(x.kind),
      };
    }),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    // 2026-12-28 사용자 결정 ‘두 개 리스트만’ → 같은 날 ‘좀 더 보여 줄까’: 가까운 다섯 줄
    .slice(0, 5);
  // 2026-12-29 사용자 결정(달 머리 대신 날짜별 묶음): 같은 날 일정을 한 묶음으로, 순서는 그대로
  const groups = rows.reduce<{ date: string; list: Row[] }[]>((acc, r) => {
    const last = acc[acc.length - 1];
    if (last?.date === r.date) last.list.push(r);
    else acc.push({ date: r.date, list: [r] });
    return acc;
  }, []);

  return (
    <>
      {/* 2026-12-28 사용자 결정 ‘달력에서 이 영역 제거’: 다음 경조사 D-day 카드(큰 D-27 + ‘준비하기’)는 없앴다
          — 바로 아래 ‘다가오는 일정’ 첫 줄이 같은 것을 말하고 있었다 */}
      <section className="hg-stack" aria-label={copy.upcomingList}>
        {/* 2026-12-01 사용자 결정: 좁은 창 ‘+ 일정 추가’는 고른 날 자리(Y-04) 하나로 모음.
            넓은 창 제목 줄 ‘+ 일정 추가’는 그대로 */}
        <SectionHeader title={copy.upcomingList} />
        {!rows.length ? (
          <p className="hg-help hg-empty__line" style={{ margin: 0 }}>
            {copy.none60}
          </p>
        ) : (
          // 2026-12-29: 묶음 머리 왼쪽 날짜·요일, 오른쪽 D-day(7일 안은 진하게) 한 번. 묶음 사이 얇은 선
          <div className="hg-cal__groups">
            {groups.map((g) => {
              const n = dday(d.today, g.date);
              return (
                <div key={g.date} className="hg-cal__group">
                  <h3 className="hg-cal__when">
                    <span>{formatDateWeekday(g.date)}</span>
                    <span className={n <= 7 ? 'hg-cal__dday is-near' : 'hg-cal__dday'}>
                      {copy.dday(n)}
                    </span>
                  </h3>
                  <div className="hg-list">
                    {g.list.map((r) => (
                      <ListRow
                        key={r.key}
                        lead={
                          r.art && hasIllustration(r.art) ? (
                            <Lead art={<Illustration name={r.art} className="hg-cal__img" />} />
                          ) : undefined
                        }
                        label={r.label}
                        sub={r.sub}
                        value={r.who ? <span className="hg-cal__who">{r.who}</span> : undefined}
                        // 2026-12-28 사용자 결정 ‘다가오는 일정에서 경로 없애기’: 보여 주기만 한다
                        chevron={false}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
