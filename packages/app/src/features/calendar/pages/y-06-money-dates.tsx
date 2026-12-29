import {
  Button,
  EmptyState,
  Icon,
  Illustration,
  Lead,
  ListRow,
  MonthSheet,
  PageHeader,
  hasIllustration,
} from '@sweetwo/ui';
import { careArtKey, dday, formatSlashDow } from '@sweetwo/core';
import { useState } from 'react';
import { MainFrame, LoadingFrame } from '../../frame';
import { useBackOr } from '../../../shared/back-or';
import { money, useMask } from '../../../shared/mask';
import { useCarerDot } from '../carer-dot';
import { copy } from '../copy';
import { useCalendarData } from '../data';
import { CalendarLoadError } from '../frame';

/**
 * 금융 일정 목록(2026-12-28 사용자 결정 “전체·일정·금융 일정 탭 제거하고 금융 일정은 헤더 오른쪽에 아이콘 버튼을
 * 하나 두어서 클릭하면 금융 일정 리스트를 볼 수 있는 화면으로 이동, 금융 일정이 없으면 고양이 엠티 화면으로”).
 *
 * - **캘린더에 적은 금액만**(같은 날 ‘기능 분리’): 자산 만기·사용할 곳 메모·저축·투자 기한·월 수입날은 넣지 않는다.
 * - **달마다 넘겨 본다**(같은 날 “달 별로 다 볼 수 있게 해야지”): 달력과 같은 달 머리 “12월 ⌄” → 연·월 시트.
 * - 줄은 누르지 않는다(캘린더 밖으로 가는 길은 두지 않는다 — 같은 날 결정)
 */
export function Y06MoneyDates() {
  const back = useBackOr('/calendar');
  const { masked } = useMask();
  const carerDot = useCarerDot();
  const d = useCalendarData();
  const [ym, setYm] = useState<[number, number] | null>(null);
  const [sheet, setSheet] = useState(false);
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
  const [ty, tm] = d.today.split('-').map(Number) as [number, number];
  const [y, m] = ym ?? [ty, tm];
  // 그 달에 금액을 메모해 둔 일정(지난 날도 그 달 것은 모두 보여 준다)
  const rows = d.caresOf(y, m).filter((x) => x.care.budget > 0);
  return (
    <MainFrame
      sub="detail"
      current="calendar"
      columns={[
        <div key="c" className="hg-stack">
          <PageHeader title={copy.moneyTitle} backLabel={copy.back} onBack={back} />
          {/* 캘린더와 같은 달 머리 ‹ 12월 ›(2026-12-29 사용자 결정 ‘금융 일정에서도 같은 걸로’) */}
          <div className="hg-cal__head">
            <div className="hg-cal__nav">
              <button
                type="button"
                className="hg-cal__arrow"
                aria-label={copy.prevMonth}
                onClick={() => setYm(m === 1 ? [y - 1, 12] : [y, m - 1])}
              >
                <Icon name="chevron-left" size={16} />
              </button>
              <button
                type="button"
                className="hg-cal__month"
                aria-label={copy.monthMenu(y, m)}
                aria-haspopup="dialog"
                onClick={() => setSheet(true)}
              >
                <b aria-hidden="true">{y !== ty ? copy.monthTextYear(y, m) : copy.monthLabel(m)}</b>
              </button>
              <button
                type="button"
                className="hg-cal__arrow"
                aria-label={copy.nextMonth}
                onClick={() => setYm(m === 12 ? [y + 1, 1] : [y, m + 1])}
              >
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
            {/* 2026-12-28 사용자 결정 ‘다른 달로 가면 이번 달로 돌아갈 수 있는 버튼’(달력 ‘오늘’ 알약과 같은 자리) */}
            {(y !== ty || m !== tm) && (
              <Button size="sm" className="hg-cal__today" onClick={() => setYm(null)}>
                {copy.thisMonth}
              </Button>
            )}
          </div>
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
                setYm([ny, nm]);
              }}
            />
          )}
          {rows.length === 0 ? (
            <EmptyState title={copy.moneyEmpty} />
          ) : (
            <div className="hg-list">
              {rows.map((x, i) => {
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
                    // 날짜 + 메모해 둔 금액(2026-12-28 ‘그냥 금액만 적어’). 날짜는 앱 공통 “10/20(화)”(2026-12-29 ‘날짜 형식 다 이걸로 공통 통일’)
                    sub={`${formatSlashDow(x.date)}, ${money(x.care.budget, masked)}`}
                    value={
                      // 2026-12-28 사용자 결정 ‘금융 일정에서도 누구 건지 보여야 할 듯’
                      <span className="hg-cal__who">
                        {carerDot(x.care)}
                        <span className="hg-cal__dday">{copy.dday(dday(d.today, x.date))}</span>
                      </span>
                    }
                    chevron={false}
                  />
                );
              })}
            </div>
          )}
        </div>,
      ]}
    />
  );
}
