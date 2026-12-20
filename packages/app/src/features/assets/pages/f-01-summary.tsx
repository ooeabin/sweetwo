import { assetOwnership, formatWon, formatYm, partnerLabel, type AssetSide } from '@sweetwo/core';
import { Band, Button, FolderCard, GuideEmpty, List, MonthBars } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { money, moneyShort, useMask } from '../../../shared/mask';
import { netWorthTrend, RankBanner, SkelBody } from '../../frame';
import { AssetsFrame } from '../assets-frame';
import { copy } from '../copy';
import { useAssetsData } from '../data';
import { assetGroupSummaries, assetSidePath } from '../groups';

// F-01 폴더 홈(23 F-01, 2026-12-20 사용자 결정 ‘폴더 재구성’, 예전 2026-11-30 ‘A안 한 장 목록’): 하위 탭 없이 한 화면에
// 순자산(이름표 13 → 큰 값 28/700, 늘 평가금액 기준 → 지난달 대비 문장) → 달마다 순자산 막대(MonthBars, 보기만)
// → 띠 → 큰 폴더 카드 둘(📁 자산 / 📁 부채, 합계 + 항목 수 + ›, 누르면 그 side의 F-02 폴더 열기) → 띠 → “또래 가구 중간값 보기 ›”.
// 빈 상태는 안내 판(제목 + 번호 3줄 + 예시 판 + 아래 고정 주 버튼 ‘자산 입력하기’, 2026-12-03 사용자 결정).
// 합계·항목 수는 서버가 공개 단계대로 거른 값(내 ‘숨기기’ 포함, 파트너 ‘총액만’ 합계 포함, 파트너 ‘숨기기’ 없음) 그대로
export function F01Summary() {
  const nav = useNavigate();
  const d = useAssetsData();
  const { masked } = useMask();
  const m = (v: number) => money(v, masked);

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
    body = <SkelBody shape="networth" />;
  } else {
    const nw = d.nw;
    const any = d.items.length > 0 || d.sums.length > 0;
    // 2026-12-03 사용자 결정 “자산 관리 빈 상태일 때도 W-02 빈 상태처럼”: 자산·부채가 하나도 없으면
    // 한 장 목록 뼈대 대신 안내 판(제목 + 번호 3줄 + 예시 판 + 아래 고정 주 버튼 ‘자산 입력하기’)
    if (!any)
      return (
        <AssetsFrame>
          <GuideEmpty
            title={copy.guideTitle}
            steps={copy.guideSteps}
            sampleHead={copy.guideSampleHead}
            sampleTag={copy.guideSampleTag}
            sampleSr={copy.guideSampleSr}
            rows={copy.guideSample}
            action={{ label: copy.guideAction, onClick: () => nav('/assets/new') }}
          />
        </AssetsFrame>
      );
    const trend = any ? netWorthTrend(d.history, nw) : null;
    const change = trend?.change ?? null;
    const series = trend ? trend.series.slice(-6) : [];
    const now = series[series.length - 1];
    // 끝 값은 폭이 좁아 짧은 표기(11 공통 6장 예외 표, 막대 위 값과 같은 자리): “8,780만”
    const short = (v: number) => moneyShort(v, masked).replace(/\u00a0원$/, '');
    // 폴더 카드 하나(2026-12-20 ‘폴더 재구성’): 그 side 전체 합계 + 항목 수 + ›. 누르면 F-02 폴더 열기(?side=)
    const folder = (s: AssetSide) => {
      const groups = assetGroupSummaries(d.items, d.sums, s);
      const total = s === 'asset' ? nw.assets : nw.debts;
      const title = s === 'asset' ? copy.assetsLabel : copy.debtsLabel;
      const count = groups.reduce((t, g) => t + g.count, 0);
      const open = () => {
        track('asset_folder_opened', { side: s });
        nav(assetSidePath(s));
      };
      return (
        <FolderCard
          art="hub-assets-folder"
          tone={s}
          title={title}
          value={m(total)}
          count={copy.folderCount(count)}
          ariaLabel={copy.folderOpen(title)}
          onClick={open}
        />
      );
    };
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
          <span className="hg-networth__label">{copy.ourNetWorth}</span>
          <span className="hg-networth__value">{any ? m(nw.net) : formatWon(0)}</span>
          {change !== null && change !== 0 && (
            // 증감 금액만 invest-ink(늘면 초록, 줄면 살구, 2026-11-27 ‘버튼·색 정리’ 자산 그래프 증감 예외)
            <span className={change > 0 ? 'hg-networth__delta' : 'hg-networth__delta is-down'}>
              {copy.lastMonth} <b>{m(Math.abs(change))}</b> {change > 0 ? copy.grew : copy.shrank}
            </span>
          )}
          {/* 달마다 순자산 막대(23 F-01 4번 MonthBars 그대로, 최근 6달, 이번 달만 진하게 + 값). 기록이 2달 미만이면 없음.
              보기만(2026-11-30 사용자 결정: 첫 화면에 예전 막대, 따로 보는 F-01b는 없앰) */}
          {now && series.length >= 2 && (
            <MonthBars
              label={`${copy.monthly}, ${formatYm(now.month)} ${m(now.net)}`}
              nowText={short(now.net)}
              bars={series.map((x, i) => ({
                key: x.month,
                label: `${Number(x.month.slice(5, 7))}월`,
                value: x.net,
                tip: `${formatYm(x.month)} ${m(x.net)}`,
                now: i === series.length - 1,
              }))}
            />
          )}
        </section>
        <Band />
        {/* 큰 폴더 카드 둘(2026-12-20 ‘폴더 재구성’): 자산 / 부채. 누르면 그 side F-02 폴더 열기 */}
        <section className="hg-folders" aria-label={copy.title}>
          {folder('asset')}
          {folder('debt')}
        </section>
        <Band />
        <List>
          {/* 자산 순위 줄(23 F-01 0번): (나)·자산 없음 “또래 가구 중간값 보기 ›”, (가) 순위 문장 + ‘확인하기’·광고 규칙 그대로 */}
          <RankBanner />
        </List>
      </>
    );
  }
  return <AssetsFrame>{body}</AssetsFrame>;
}
