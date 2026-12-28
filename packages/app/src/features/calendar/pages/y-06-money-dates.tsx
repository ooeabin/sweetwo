import { EmptyState, ListRow, Illustration, Lead, hasIllustration, PageHeader } from '@sweetwo/ui';
import { careArtKey, dday, formatDateWeekday } from '@sweetwo/core';
import { MainFrame, LoadingFrame } from '../../frame';
import { useBackOr } from '../../../shared/back-or';
import { money, useMask } from '../../../shared/mask';
import { copy } from '../copy';
import { useCalendarData } from '../data';
import { CalendarLoadError } from '../frame';

/**
 * 금융 일정 목록(2026-12-28 사용자 결정 “전체·일정·금융 일정 탭 제거하고 금융 일정은 헤더 오른쪽에 아이콘 버튼을
 * 하나 두어서 클릭하면 금융 일정 리스트를 볼 수 있는 화면으로 이동, 금융 일정이 없으면 고양이 엠티 화면으로”).
 * 달력과 같은 재료를 쓰고, 줄은 누르지 않는다(달력 밖으로 가는 길은 두지 않는다 — 같은 날 결정)
 */
export function Y06MoneyDates() {
  const back = useBackOr('/calendar');
  const { masked } = useMask();
  const d = useCalendarData();
  if (d.failed)
    return (
      <MainFrame
        sub="detail"
        current="calendar"
        columns={[
          <div key="e" className="hg-stack">
            <PageHeader title={copy.moneyTitle} backLabel={copy.back} onBack={back} />
            <CalendarLoadError onRetry={d.retry} />
          </div>,
        ]}
      />
    );
  if (d.loading) return <LoadingFrame sub="detail" current="calendar" />;
  const [y, m] = d.today.split('-').map(Number) as [number, number];
  /**
   * 2026-12-28 사용자 결정 “월 수입·자산 관리·캘린더의 기능을 모두 분리할 거임 / 금융 일정에는
   * 캘린더에 적히는 금액만”: 자산·부채 만기, 사용할 곳 메모, 저축·투자 기한, 월 수입날은 넣지 않는다.
   * 캘린더 날짜 시트에서 금액을 메모해 둔 일정만 달 단위로 묶어(이번 달부터 여섯 달) 보여 준다
   */
  const months = Array.from({ length: 6 }, (_, i) => {
    const t = y * 12 + (m - 1) + i;
    return [Math.floor(t / 12), (t % 12) + 1] as const;
  }).map(([yy, mm]) => ({
    ym: `${yy}-${String(mm).padStart(2, '0')}`,
    month: mm,
    dates: d.caresOf(yy, mm).filter((x) => x.care.budget > 0 && x.date >= d.today),
  }));
  const rows = months.flatMap((x) => x.dates);
  return (
    <MainFrame
      sub="detail"
      current="calendar"
      columns={[
        <div key="c" className="hg-stack">
          <PageHeader title={copy.moneyTitle} backLabel={copy.back} onBack={back} />
          {rows.length === 0 ? (
            <EmptyState title={copy.moneyEmpty} />
          ) : (
            months
              .filter((x) => x.dates.length > 0)
              .map((mo) => (
                <div key={mo.ym} className="hg-stack" style={{ gap: 'var(--space-2)' }}>
                  <h3 className="hg-cal__monthhead">{copy.monthHead(mo.month)}</h3>
                  <div className="hg-list">
              {mo.dates.map((x, i) => {
                const art = careArtKey(x.care);
                return (
                  <ListRow
                    key={`${x.date}-${x.care.id}-${i}`}
                    lead={
                      hasIllustration(art) ? (
                        <Lead art={<Illustration name={art} className="hg-cal__img" />} />
                      ) : undefined
                    }
                    label={x.care.name}
                    // 날짜 + 메모해 둔 금액(2026-12-28 ‘그냥 금액만 적어’)
                    sub={`${formatDateWeekday(x.date)}, ${money(x.care.budget, masked)}`}
                    value={
                      <span className="hg-cal__dday">{copy.dday(dday(d.today, x.date))}</span>
                    }
                    chevron={false}
                  />
                );
              })}
                  </div>
                </div>
              ))
          )}
        </div>,
      ]}
    />
  );
}
