import { assetOwnership, formatWon, formatYm, partnerLabel, type AssetSide } from '@sweetwo/core';
import { AddRow, Band, Button, List, ListRow, SectionHeader, MonthBars } from '@sweetwo/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { money, moneyShort, useMask } from '../../../shared/mask';
import { netWorthTrend, RankBanner, SkelBody } from '../../frame';
import { AssetsFrame } from '../assets-frame';
import { copy } from '../copy';
import { useAssetsData } from '../data';
import { assetGroupPath, assetGroupSummaries, type AssetGroupSummary } from '../groups';
import type { TrendNavState } from './f-01b-trend';

// F-01 자산 관리 한 장 목록(23 F-01, 2026-11-30 사용자 결정 ‘A안 한 장 목록’ + 같은 날 ‘그래프 먼저’): 하위 탭 없이 한 화면에
// 순자산(이름표 13 + 오른쪽 글자 버튼 ‘원금으로 보기’/‘평가금액으로 보기’ → 큰 값 28/700 → 지난달 대비 문장) → 달마다 순자산 막대(MonthBars, 누르면 F-01b)
// → 띠 → ‘자산’ 묶음(SectionHeader 15/700 + 합계 13 slate, 종류 줄 ListRow 이름 + 보조 개수 + 금액 → F-02 종류 목록) → 띠 → ‘부채’ 묶음 → 띠 → “또래 가구 중간값 보기 ›”.
// 빈 상태도 같은 뼈대(2026-11-30 사용자 결정, W-01 빈 묶음 A안과 같은 방식): 순자산 0원(변화 문장·그래프·전환 버튼 없음),
// 입력이 없는 쪽 묶음은 머리(합계 숨김) + ‘+ 자산 추가’ / ‘+ 부채 추가’ 한 줄 → F-03(칩 표 자주 쓰는 것 + 더 보기는 그 화면 안).
// 합계·줄 금액은 서버가 공개 단계대로 거른 값(내 ‘숨기기’ 포함, 파트너 ‘총액만’ 합계 포함, 파트너 ‘숨기기’ 없음) 그대로
export function F01Summary() {
  const nav = useNavigate();
  const d = useAssetsData();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);
  const [principal, setPrincipal] = useState(false);

  let body;
  if (d.failed) {
    body = (
      <div className="hg-card hg-stack">
        <p className="hg-card__meta">{copy.loadFailed}</p>
        <Button variant="primary" onClick={d.retry}>
          {copy.retry}
        </Button>
      </div>
    );
  } else if (d.loading) {
    body = <SkelBody shape="cards" />;
  } else {
    const nw = d.nw;
    const any = d.items.length > 0 || d.sums.length > 0;
    const trend = any ? netWorthTrend(d.history, nw, principal) : null;
    const change = trend?.change ?? null;
    const series = trend ? trend.series.slice(-6) : [];
    const now = series[series.length - 1];
    // 끝 값은 폭이 좁아 짧은 표기(11 공통 6장 예외 표, 막대 위 값과 같은 자리): “8,780만”
    const short = (v: number) => moneyShort(v, masked).replace(/ 원$/, '');
    const side = (s: AssetSide) => {
      const groups = assetGroupSummaries(d.items, d.sums, s);
      const total = s === 'asset' ? nw.assets : nw.debts;
      const title = s === 'asset' ? copy.assetsLabel : copy.debtsLabel;
      const open = (g: AssetGroupSummary) => {
        track('asset_group_opened', { side: s, grp: g.key });
        nav(assetGroupPath(g.key));
      };
      return (
        <section className="hg-stack" aria-label={title}>
          {/* 묶음 머리(SectionHeader) 제목 15/700 + 합계 13/400 slate(강약 기준 6번 1차 ‘공통’). 그 쪽 입력이 없으면 합계 숨김 */}
          <SectionHeader title={title} count={groups.length ? m(total) : undefined} />
          {groups.length > 0 && (
            <List>
              {groups.map((g) => (
                <ListRow
                  key={g.key}
                  // 이름이 주인공인 목록 줄 = ListRow 기본: 이름 17/400 + 보조 13 stone(개수) + 금액 17/700 ›
                  label={g.name}
                  sub={copy.groupCount(g.count)}
                  value={m(g.total)}
                  onClick={() => open(g)}
                />
              ))}
            </List>
          )}
          {/* 빈 쪽은 머리 + 이 줄 하나(W-01 빈 묶음 A안과 같은 방식). 칩 표(자주 쓰는 것 + 더 보기)는 F-03 안 */}
          <AddRow
            block
            label={s === 'debt' ? copy.addDebtRow : copy.addAssetRow}
            onClick={() => nav(`/assets/new?side=${s}`)}
          />
        </section>
      );
    };
    const trendState: TrendNavState = { principal };
    // 2026-11-18 파트너 소식 줄: 내 것이 하나도 없고 파트너가 ‘모두’·‘총액만’으로 입력했으면 맨 위 회색 한 줄(금액은 말하지 않음)
    const own = assetOwnership(d.items, d.sums, d.me?.id);
    const partnerNews = own.mine === 0 && !!d.couple?.joined && own.partner > 0;
    body = (
      <>
        {partnerNews && (
          <p className="hg-q__help" style={{ margin: 0 }}>
            {copy.partnerWrote(partnerLabel(d.couple?.partnerName))}
          </p>
        )}
        <section className="hg-stack hg-networth" aria-label={copy.ourNetWorth}>
          <span className="hg-networth__head">
            <span className="hg-networth__label">{copy.ourNetWorth}</span>
            {/* 23 F-01 고친 점: 평가금액 기준이 기본, 누르면 원금 기준(06 6장). 큰 숫자·지난달 대비·그래프, F-01b 막대도 같은 기준. 기억하지 않음 */}
            {any && (
              <Button variant="link" onClick={() => setPrincipal(!principal)}>
                {principal ? copy.valueView : copy.principalView}
              </Button>
            )}
          </span>
          <span className="hg-networth__value">
            {any ? m(principal ? nw.principalNet : nw.net) : formatWon(0)}
          </span>
          {change !== null && change !== 0 && (
            // 증감 금액만 invest-ink(늘면 초록, 줄면 살구, 2026-11-27 ‘버튼·색 정리’ 자산 그래프 증감 예외)
            <span className={change > 0 ? 'hg-networth__delta' : 'hg-networth__delta is-down'}>
              {copy.lastMonth} <b>{m(Math.abs(change))}</b> {change > 0 ? copy.grew : copy.shrank}
            </span>
          )}
          {/* 달마다 순자산 막대(23 F-01 4번 MonthBars 그대로, 최근 6달, 이번 달만 진하게 + 값). 기록이 2달 미만이면 없음.
              그림 전체가 한 버튼 → F-01b(2026-11-30 사용자 결정: 첫 화면에 예전 막대) */}
          {now && series.length >= 2 && (
            <MonthBars
              label={`${copy.trendNav}, ${formatYm(now.month)} ${m(now.net)}`}
              nowText={short(now.net)}
              bars={series.map((x, i) => ({
                key: x.month,
                label: `${Number(x.month.slice(5, 7))}월`,
                value: x.net,
                tip: `${formatYm(x.month)} ${m(x.net)}`,
                now: i === series.length - 1,
              }))}
              onClick={() => {
                track('networth_trend_opened', { principal });
                nav('/assets/trend', { state: trendState });
              }}
            />
          )}
        </section>
        <Band />
        {side('asset')}
        {side('debt')}
        <List>
          {/* 자산 순위 줄(23 F-01 0번): (나)·자산 없음 “또래 가구 중간값 보기 ›”, (가) 순위 문장 + ‘확인하기’·광고 규칙 그대로 */}
          <RankBanner />
        </List>
      </>
    );
  }
  return <AssetsFrame>{body}</AssetsFrame>;
}
