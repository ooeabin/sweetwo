import {
  assetChipGroupArt,
  assetOwnership,
  formatWon,
  formatYm,
  partnerLabel,
  type AssetSide,
} from '@sweetwo/core';
import { AddRow, Band, Button, FolderCard, List, MonthBars, SectionHeader } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { moneyOrDash, moneyShort, useMask } from '../../../shared/mask';
import { netWorthTrend, RankBanner, SkelBody } from '../../frame';
import { AssetsFrame } from '../assets-frame';
import { copy } from '../copy';
import { useAssetsData } from '../data';
import { assetGroupPath, assetGroupSummaries } from '../groups';

// F-01 폴더 홈(23 F-01, 2026-12-20 사용자 결정 ‘폴더 재구성’, 예전 2026-11-30 ‘A안 한 장 목록’): 하위 탭 없이 한 화면에
// 순자산(이름표 13 → 큰 값 28/700, 늘 평가금액 기준 → 지난달 대비 문장) → 달마다 순자산 막대(MonthBars, 보기만)
// → 큰 폴더 카드 둘(📁 자산 / 📁 부채, 합계 + 항목 수 + ›, 누르면 그 side의 F-02 폴더 열기) → 띠 → 순위 줄(RankBanner, 홈과 같은 문구).
// 빈 상태는 안내 판(제목 + 번호 3줄 + 예시 판 + 아래 고정 주 버튼 ‘자산 입력하기’, 2026-12-03 사용자 결정).
// 합계·항목 수는 서버가 공개 단계대로 거른 값(내 ‘숨기기’ 포함, 파트너 ‘총액만’ 합계 포함, 파트너 ‘숨기기’ 없음) 그대로
export function F01Summary() {
  const nav = useNavigate();
  const d = useAssetsData();
  const { masked } = useMask();
  // 2026-12-21 사용자 결정: 자산 관리에서 아직 안 넣은 금액(0원)은 ‘-원’
  const m = (v: number) => moneyOrDash(v, masked);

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
    // 2026-12-21 사용자 결정 “자산 관리에서 항목이 하나도 없을 때도 폴더 화면이 제일 먼저 보이게 해”:
    // 예전 빈 상태(안내 판 GuideEmpty + 주 버튼 ‘자산 입력하기’, 2026-12-03)는 없앴다. 비어 있어도 폴더 홈을
    // 그대로 보여 주고(순자산 0원, 막대는 기록이 없어 숨김, 폴더 카드 둘은 ‘항목 0개’), 추가는 폴더를 열어 ‘+ 파일 추가’로 한다
    const trend = any ? netWorthTrend(d.history, nw) : null;
    const change = trend?.change ?? null;
    const series = trend ? trend.series.slice(-6) : [];
    const now = series[series.length - 1];
    // 끝 값은 폭이 좁아 짧은 표기(11 공통 6장 예외 표, 막대 위 값과 같은 자리): “8,780만”
    const short = (v: number) => moneyShort(v, masked).replace(/\u00a0원$/, '');
    /**
     * 묶음 폴더 하나(2026-12-21 사용자 결정 ‘묶음 폴더 + 자산/부채 머리글’): 그 묶음 합계 + 항목 수.
     * 누르면 그 묶음만 연다(F-02 `?grp=`). 예전 ‘자산/부채 폴더 카드 둘’은 폴더가 둘뿐이라 폴더답지 않고
     * 파일까지 두 번 들어가야 했다 — 이제 묶음이 폴더고, 자산·부채는 머리글로 가른다
     */
    const folder = (s: AssetSide, g: ReturnType<typeof assetGroupSummaries>[number]) => (
      <FolderCard
        key={`${s}-${g.key}`}
        art={assetChipGroupArt(g.key) ?? 'hub-assets-folder'}
        tone={s}
        title={g.name}
        value={m(g.total)}
        count={copy.folderCount(g.count)}
        ariaLabel={copy.folderOpen(g.name)}
        onClick={() => {
          track('asset_folder_opened', { side: s });
          nav(assetGroupPath(g.key));
        }}
      />
    );
    /** 한 쪽(자산/부채) 묶음: 머리글 + 폴더들 + ‘+ 파일 추가’ */
    const sideBlock = (s: AssetSide) => {
      const groups = assetGroupSummaries(d.items, d.sums, s);
      const total = s === 'asset' ? nw.assets : nw.debts;
      const title = s === 'asset' ? copy.assetsLabel : copy.debtsLabel;
      return (
        <section className="hg-stack hg-side" aria-label={title}>
          {/* 2026-12-21 사용자 결정 “한 줄로”: 쪽 이름 왼쪽 + 합계 오른쪽 한 줄 */}
          <SectionHeader title={title} count={m(total)} />
          {groups.length > 0 && (
            <div className="hg-folders">{groups.map((g) => folder(s, g))}</div>
          )}
          {/* 2026-12-21 사용자 결정 “여기서는 파일 추가가 아니라 폴더 추가”: 폴더 홈에서 더하는 것은 폴더다
              (종류를 고르면 그 폴더가 생기고 그 안에 파일이 들어간다). 폴더 그림을 글자 앞에 둔다 */}
          <AddRow
            block
            className="hg-addrow--file"
            art={s === 'debt' ? 'hub-debts-folder' : 'hub-assets-folder'}
            label={copy.addFolderRow}
            onClick={() => nav(`/assets/new?side=${s}`)}
          />
        </section>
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
        {/* 2026-12-21 사용자 결정 “자산과 부채 사이는 굵은 디바이더가 아니라 얇은 디바이더로” */}
        <div className="hg-sides">
          {sideBlock('asset')}
          {sideBlock('debt')}
        </div>
        {/* 2026-12-21 사용자 결정 “또래 가구 영역 위에는 굵은 디바이더 두자”(순자산 ↔ 폴더 카드 사이 띠는 없앰) */}
        <Band />
        <List>
          {/* 자산 순위 줄(23 F-01 0번). 2026-12-21 사용자 결정 ‘문구는 통일, 생김새는 나눔’:
              홈 티저(H-17)와 **같은 문구**(“또래 가구와 자산 비교해 보기”)를 쓰되 생김새는 조용한 이동 줄이다
              — 홈은 발견(흐린 맛보기 + 막대), 여기는 기능 입구. 같은 유도 카드를 한 탭 만에 두 번 보지 않게 */}
          <RankBanner />
        </List>
      </>
    );
  }
  return <AssetsFrame>{body}</AssetsFrame>;
}
