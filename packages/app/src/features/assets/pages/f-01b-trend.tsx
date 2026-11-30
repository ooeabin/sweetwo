import { formatYm } from '@sweetwo/core';
import { Button, MonthBars, PageHeader } from '@sweetwo/ui';
import { useLocation, useNavigate } from 'react-router-dom';
import { money, moneyShort, useMask } from '../../../shared/mask';
import { LoadingFrame, MainFrame, netWorthTrend } from '../../frame';
import { copy } from '../copy';
import { useAssetsData } from '../data';

/** F-01 ‘원금으로 보기’ 상태를 실어 보냄(기억하지 않음: 주소로 바로 열면 평가금액 기준) */
export interface TrendNavState {
  principal: boolean;
}

// F-01b 달마다 순자산(23 F-01b, 2026-11-30 ‘A안 한 장 목록’): F-01에 있던 순자산 막대(MonthBars, 최근 6달)를 그대로 옮긴 하위 화면.
// 머리 ‹ + “달마다 순자산”. 막대 모양·값 규칙(23 F-01 4번)은 그대로, 그래프 개선은 다음 과제
export function F01bTrend() {
  const nav = useNavigate();
  const loc = useLocation();
  const principal = (loc.state as TrendNavState | null)?.principal === true;
  const d = useAssetsData();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  if (d.loading) return <LoadingFrame sub="detail" current="assets" />;
  const header = (
    <PageHeader title={copy.monthly} backLabel={copy.back} onBack={() => nav('/assets')} />
  );
  let content;
  if (d.failed) {
    content = (
      <div className="hg-card hg-stack">
        <p className="hg-card__meta">{copy.loadFailed}</p>
        <Button variant="primary" onClick={d.retry}>
          {copy.retry}
        </Button>
      </div>
    );
  } else {
    const series = netWorthTrend(d.history, d.nw, principal).series.slice(-6);
    const now = series[series.length - 1];
    // 막대 위 지금 값은 폭이 좁아 짧은 표기(11 공통 6장 예외 표): “1,600만”
    const short = (v: number) => moneyShort(v, masked).replace(/ 원$/, '');
    content = (
      <section className="hg-stack" aria-label={copy.monthly}>
        <MonthBars
          label={now ? `${copy.monthly}, ${formatYm(now.month)} ${m(now.net)}` : copy.monthly}
          nowText={now ? short(now.net) : undefined}
          bars={series.map((x, i) => ({
            key: x.month,
            label: `${Number(x.month.slice(5, 7))}월`,
            value: x.net,
            tip: `${formatYm(x.month)} ${m(x.net)}`,
            now: i === series.length - 1,
          }))}
        />
        {/* 2026-11-30 F-01 맨 아래 스위치 도움말을 여기로(F-01은 이름표 줄 글자 버튼 하나) */}
        <p className="hg-help" style={{ margin: 0 }}>
          {copy.principalViewHelp}
        </p>
      </section>
    );
  }
  return (
    <MainFrame
      sub="detail"
      current="assets"
      columns={[
        <div key="t" className="hg-stack hg-detail">
          {header}
          {content}
        </div>,
      ]}
    />
  );
}
