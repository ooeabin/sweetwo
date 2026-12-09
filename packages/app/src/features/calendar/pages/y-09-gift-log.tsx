import { formatDateFull, giftRepeated } from '@sweetwo/core';
import { Button, EmptyState, LineTabs, ListRow, PageHeader, SectionHeader } from '@sweetwo/ui';
import { fetchCarePhotos, qk } from '@sweetwo/api';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { money, useMask } from '../../../shared/mask';
import { usePhotoUrls } from '../../../shared/photo';
import { LoadingFrame, MainFrame } from '../../frame';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { useCalendarData } from '../data';
import { startCareAdd } from './y-07-care-add';

type View = 'care' | 'year';
const VIEW_KEY = 'sweetwo.gift-view';
const readView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'year' ? 'year' : 'care';
  } catch {
    return 'care';
  }
};

// Y-09 선물 기록(24 Y-09, 재기획): 무엇을, 언제, 얼마 드렸는지. 경조사별 / 연도별 보기(기기에 기억).
// 같은 경조사에 2년 안 같은 선물이면 “작년에도 드렸어요”. 행 → 그 경조사 상세(Y-05).
// 사진(Y-08c)이 있으면 행 앞에 첫 사진 미리보기 + “사진 3장” [확인 필요]
export function Y09GiftLog() {
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면 달력으로(shared/back-or.ts)
  const goBack = useBackOr('/calendar');
  const c = useCalendarData();
  const { masked } = useMask();
  const m = (x: number) => money(x, masked);
  const [view, setView] = useState<View>(readView);
  const photos = useQuery({ queryKey: qk.carePhotos, queryFn: fetchCarePhotos }).data ?? [];
  const firstOf = (id: string) => photos.find((p) => p.care_record_id === id);
  const urls = usePhotoUrls(
    [...new Set(photos.map((p) => p.care_record_id))].map((id) => firstOf(id)?.path),
  );
  if (c.loading) return <LoadingFrame sub="detail" current={'calendar'} />;

  const careOf = (id: string) => c.cares.find((x) => x.id === id);
  const rows = c.records
    .filter((r) => careOf(r.care_day_id))
    .sort((a, b) => (a.occurs_on < b.occurs_on ? 1 : -1));
  const what = (r: (typeof rows)[number]) =>
    copy.giftedWhat(
      (['cash', 'gift', 'meal'] as const)
        .filter((g) => r.gifts.includes(g))
        .map((g) => (g === 'gift' && r.gift_name ? r.gift_name : copy.gifts[g])),
    );

  // 묶음: 경조사별(가장 최근 기록 순) / 연도별(최근 해부터)
  const groups: { key: string; title: string; items: typeof rows }[] = [];
  const push = (key: string, title: string, r: (typeof rows)[number]) => {
    const g = groups.find((x) => x.key === key);
    if (g) g.items.push(r);
    else groups.push({ key, title, items: [r] });
  };
  for (const r of rows)
    if (view === 'year')
      push(r.occurs_on.slice(0, 4), copy.giftedYear(Number(r.occurs_on.slice(0, 4))), r);
    else push(r.care_day_id, careOf(r.care_day_id)?.name ?? '', r);

  const body = (
    <div className="hg-stack">
      <PageHeader title={copy.gifted} backLabel={copy.back} onBack={goBack} />
      <LineTabs<View>
        label={copy.giftedViewsLabel}
        value={view}
        onChange={(v) => {
          setView(v);
          try {
            localStorage.setItem(VIEW_KEY, v);
          } catch {
            /* 기억 못 해도 됨 */
          }
        }}
        items={[
          { value: 'care', label: copy.giftedViews.care },
          { value: 'year', label: copy.giftedViews.year },
        ]}
      />
      {!rows.length ? (
        <EmptyState
          list
          title={copy.giftedEmpty}
          action={
            // 다음 행동 하나(2026-11-25 사용자 확정): 기념일을 먼저 입력해 두면 그날 한 일이 여기에 모임 → Y-07
            // 화면 일부 빈 상태라 제자리 회색 보조 버튼, 보통 크기(2026-11-26 ‘빈 상태 A안’, 예전 sm)
            <Button
              variant="secondary"
              onClick={() => {
                startCareAdd();
                nav('/calendar/add/a');
              }}
            >
              {copy.giftedEmptyAdd}
            </Button>
          }
        />
      ) : (
        groups.map((g) => (
          <section key={g.key} className="hg-stack" aria-label={g.title}>
            <SectionHeader
              title={g.title}
              count={copy.giftedSum(m(g.items.reduce((t, r) => t + r.amount, 0)))}
            />
            <div className="hg-list">
              {g.items.map((r) => {
                const care = careOf(r.care_day_id);
                const again = giftRepeated(c.records, r);
                const count = photos.filter((p) => p.care_record_id === r.id).length;
                const thumb = urls[firstOf(r.id)?.path ?? ''];
                return (
                  <ListRow
                    key={r.id}
                    label={
                      // 경조사별 보기는 묶음 머리가 경조사 이름이라 줄은 “2026년, 현금 5만 원”(2026-11-24 구역 4)
                      view === 'care'
                        ? copy.giftedYearWhat(Number(r.occurs_on.slice(0, 4)), what(r))
                        : (care?.name ?? '')
                    }
                    sub={[
                      formatDateFull(r.occurs_on),
                      view === 'care' ? null : what(r),
                      again ? copy.giftAgain : null,
                      count ? copy.giftedPhotos(count) : null,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    // 사진은 줄 오른쪽 작은 정사각 칸(40px)로: 사진 있는/없는 줄 이름 시작이 같음(2026-11-24 구역 4)
                    value={
                      <span className="hg-giftval">
                        {m(r.amount)}
                        {thumb && (
                          <span className="hg-thumb" aria-hidden="true">
                            <img src={thumb} alt="" />
                          </span>
                        )}
                      </span>
                    }
                    onClick={() => nav(`/calendar/day/${r.care_day_id}`)}
                  />
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
  return <MainFrame sub="detail" current="calendar" columns={[body]} />;
}
