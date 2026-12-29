import { fetchOpenRankRequest, qk, updateMe, type Me } from '@sweetwo/api';
import {
  formatYm,
  RANK_BASIS,
  rankBracket,
  rankChange,
  rankNextStep,
  rankTopOpen,
  todayKst,
  type RankPairResponse,
} from '@sweetwo/core';
import {
  BottomSheet,
  Button,
  Distribution,
  EmptyState,
  ListRow,
  PageHeader,
  RankRow,
  StatBlock,
  StickyBar,
  Toggle,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { toast } from '../../../shared/toast';
import {
  LoadingFrame,
  MainFrame,
  recordFirstRank,
  RankAdRequired,
  refreshRankWithAd,
  useRank,
  type RankNavState,
} from '../../frame';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { useAssetsData } from '../data';

type Pair = Extract<RankPairResponse, { mode: 'pair' }>;
type Shown = { pct: number; net: number; open: boolean; month: string };

// F-08 자산 순위 v2.2(23 ‘F-08 자산 순위 v2.2’, 06 7-8, ADR 0009 결정 11).
// (가) 연결 + 두 사람 모두 동의: 둘의 합 순위. 첫 결과는 광고 없이(record_rank_view), 그 뒤 ‘새로 확인하기’만 보상형 광고.
//     지금 서버에 연령대 안 분포가 없어 basis = 'all' → “전체 가구 가운데”, “전체 가구 기준이에요”(연령대라고 하지 않음).
//     분포·다음 칸까지·지난달 대비는 예전 그대로(값은 둘의 합). ‘홈에 순위 표시’ 스위치(기본 끔).
// (나) 그 밖: 순위 없이 또래 가구 중간값 한 줄(peer_median, 내 출생연도 연령대), 내 숫자와 나란히 놓지 않음, 광고 없음.
//     연결이면 “{이름}님과 같이 순위 보기” → F-08c. 출생연도가 없으면 6a ‘출생연도 알려 주기’.
// 예전 6번 연령대 비교 문장, ‘우리 자산은 전체 가구 중’, 매번 광고는 없앰.
export function F08Rank() {
  const nav = useNavigate();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr('/assets');
  const loc = useLocation();
  const qc = useQueryClient();
  const r = useRank();
  const d = useAssetsData();
  const nav0 = (loc.state as RankNavState | null) ?? null;
  const [first, setFirst] = useState<Pair | null>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const recording = useRef(false);
  const tracked = useRef(false);
  const openReq = useQuery({ queryKey: qk.rankRequest, queryFn: fetchOpenRankRequest });
  const { masked } = useMask();

  const pair = r?.pair.mode === 'pair' ? r.pair : null;
  const fresh = nav0?.fresh.mode === 'pair' ? nav0.fresh : null;
  // 첫 결과 무료: 본 적이 없으면 들어오자마자 기록(광고 없음). 서버가 이미 봤다고 하면 광고 단계로
  const needFirst = !!pair && !fresh && r?.viewed === false && !first && r?.state.kind !== 'empty';
  useEffect(() => {
    if (!needFirst || recording.current) return;
    recording.current = true;
    recordFirstRank(qc)
      .then((x) => {
        if (x.mode === 'pair') setFirst(x);
        track('rank_viewed', { first_free: true, ad_result: 'none', mode: 'pair' });
        tracked.current = true;
      })
      .catch((e: unknown) => {
        if (!(e instanceof RankAdRequired)) toast(copy.consentFailed);
        void qc.invalidateQueries({ queryKey: qk.rankViewed });
      });
  }, [needFirst, qc]);

  const got = fresh ?? first;
  const shownNow: Shown | null = !pair
    ? null
    : got
      ? {
          pct: got.top_pct,
          net: got.net,
          open: got.top_open,
          month: `${todayKst().slice(0, 7)}-01`,
        }
      : storedOf(r?.me ?? null);
  const hasShown = !!shownNow;
  useEffect(() => {
    if (!r || tracked.current) return;
    if (r.pair.mode === 'peer') {
      track('rank_viewed', { first_free: false, ad_result: 'none', mode: 'peer_median' });
      tracked.current = true;
    } else if (hasShown && !needFirst) {
      track('rank_viewed', {
        first_free: false,
        ad_result: nav0?.adResult ?? 'none',
        mode: 'pair',
      });
      tracked.current = true;
    }
  }, [r, hasShown, needFirst, nav0]);

  if (!r || d.loading || needFirst) return <LoadingFrame sub="detail" current="assets" />;
  const header = <PageHeader title={copy.rankTitle} backLabel={copy.back} onBack={goBack} />;

  // 자산이 하나도 없으면 순위를 만들지 않음(2026-11-24, F-01 순위 줄과 같은 안내 + 자산 입력하러 가기). 직접 주소로 열어도 같음
  if (r.state.kind === 'empty' && r.pair.mode === 'pair') {
    const body = (
      <div key="r" className="hg-stack hg-detail" style={{ gap: 0 }}>
        {header}
        <div className="hg-page">
          {/* 화면 전체가 빈 상태: 공통 빈 상태 + 아래 고정 주 버튼(2026-11-26 ‘빈 상태 A안’) */}
          <EmptyState
            list
            page
            actionPlacement="bottom"
            title={copy.rankEmptyLine}
            action={
              <Button variant="primary" block onClick={() => nav('/assets/new')}>
                {copy.rankEmptyCta}
              </Button>
            }
          />
        </div>
      </div>
    );
    return <MainFrame sub="detail" current="assets" columns={[body]} />;
  }

  // ───── (나) 순위 없음 ─────
  if (r.pair.mode === 'peer') {
    const p = r.pair;
    const c = d.couple;
    const req = openReq.data;
    const fromPartner = req && req.from_user !== r.me.id;
    const partner = c?.partnerName || '';
    const body = (
      // 머리 아래 24(다른 흰 화면과 같게, 2026-11-27): 열 간격을 0으로 두면 머리의 −8 margin 때문에 제목이 머리에 붙음
      <div key="r" className="hg-stack hg-detail">
        {header}
        <div className="hg-page" style={{ gap: 'var(--space-6)' }}>
          {p.median !== null && p.band ? (
            <StatBlock
              ariaLabel={copy.rankTitle}
              title={copy.rankPeerLine(money(p.median, masked))}
              sub={copy.rankPeerSub(
                RANK_BASIS.label,
                formatYm(RANK_BASIS.asOf.slice(0, 8) + '01'),
                copy.rankAge[p.band],
              )}
            />
          ) : (
            <div className="hg-list hg-list--plain">
              <ListRow
                label={copy.rankAskBirth}
                sub={copy.rankAskBirthSub}
                onClick={() => nav('/settings/me/birth-year?from=rank')}
              />
            </div>
          )}
          {c?.joined && req && !fromPartner && (
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.rankAskWaiting(partner)}
            </p>
          )}
          {/* 2026-11-24 ‘같이 순위 보기’는 글자 버튼 대신 아래 고정 주 버튼 */}
          {c?.joined && !(req && !fromPartner) && (
            <StickyBar>
              <Button
                variant="primary"
                block
                onClick={() =>
                  nav(fromPartner ? `/assets/rank/consent/${req.id}` : '/assets/rank/consent')
                }
              >
                {fromPartner ? copy.rankAskAnswer(partner) : copy.rankAskPair(partner)}
              </Button>
            </StickyBar>
          )}
        </div>
      </div>
    );
    return <MainFrame sub="detail" current="assets" columns={[body]} />;
  }

  // ───── (가) 둘의 합 순위 ─────
  const pr = r.pair;
  const s = r.state;
  const stale = !got && s.kind === 'stale';
  const withAd = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await refreshRankWithAd(nav, qc);
      tracked.current = false;
    } finally {
      setBusy(false);
    }
  };
  const adRow = (
    <RankRow
      title={
        stale && shownNow ? copy.rankStaleNote(Number(shownNow.month.slice(5, 7))) : copy.rankNotYet
      }
      action={stale ? copy.rankRefreshAd : copy.rankCheck}
      ad
      adLabel={copy.rankAd}
      onClick={() => void withAd()}
    />
  );
  if (!shownNow) {
    // 다시 동의한 뒤(저장 순위 없음, 본 적은 있음): 광고 뒤 확인
    const body = (
      <div key="r" className="hg-stack hg-detail">
        {header}
        {adRow}
      </div>
    );
    return <MainFrame sub="detail" current="assets" columns={[body]} />;
  }
  const v = shownNow;
  const band = pr.basis === 'age' && pr.band ? copy.rankAge[pr.band] : null;
  const month = Number(v.month.slice(5, 7));
  const change = rankChange(r.view.prev?.net ?? null, v.net);
  const prevMonth = r.view.prev ? Number(r.view.prev.month.slice(5, 7)) : null;
  const next = rankNextStep(v.net);
  // 2026-12-29 사용자 승인 시안 ‘자산 순위 다듬기’(23 F-08 v2.2): 결과 한 덩어리로 — 순위(작은 이름표 + 큰 “상위 n%”)
  // → 분포 → 출처 + ‘자세히’ → 우리 순자산·전체 가구 중앙값 → 다음 구간까지 남은 금액 → ‘홈에 순위 표시’. 굵은 띠는 없앰
  const body = (
    <div key="r" className="hg-stack hg-detail hg-detail--rank" style={{ gap: 0 }}>
      {header}
      {stale && adRow}
      <section aria-label={copy.rankTitle}>
        <Distribution
          hero
          title={
            <>
              {copy.rankPairHero1(band)} <b>{copy.rankHero2(v.pct, v.open || rankTopOpen(v.net))}</b>
            </>
          }
          note={
            change && prevMonth && !stale ? (
              change.up === 0 ? (
                copy.rankSame(prevMonth)
              ) : (
                <>
                  {copy.rankPrev(prevMonth)}
                  <b>{copy.rankPp(Math.abs(change.up))}</b>
                  {change.up > 0 ? copy.rankUp : copy.rankDown}
                </>
              )
            ) : undefined
          }
          noteDown={!!change && change.up < 0}
          sub={
            <>
              <span>{RANK_BASIS.label}</span>
              <Button variant="link" onClick={() => setMore(true)}>
                {copy.rankMore}
              </Button>
            </>
          }
          percentile={100 - v.pct}
          axis={copy.rankAxis}
          youLabel={copy.rankYou}
          ariaLabel={copy.rankAria(v.pct)}
        />
      </section>
      <div className="hg-list hg-list--plain hg-rankvals">
        <ListRow label={copy.rankPairOurs(month)} value={money(v.net, masked)} chevron={false} />
        <ListRow
          label={copy.rankMedian}
          value={money(RANK_BASIS.medianNet, masked)}
          chevron={false}
        />
      </div>
      {next && (
        <section className="hg-ranknext" aria-label={copy.rankNextLabel(next.top)}>
          <span>{copy.rankNextLabel(next.top)}</span>
          <b>{copy.rankNextBig(money(next.need, masked))}</b>
        </section>
      )}
      {/* 23 F-08 v2.2: ‘홈에 순위 표시’(rank_badge_home, H-04 배지) 기본 끔, (가)일 때만 */}
      <div className="hg-card">
        <Toggle
          label={copy.rankHomeBadge}
          checked={r.me.rank_badge_home}
          onChange={async (on) => {
            try {
              await updateMe({ rank_badge_home: on });
              track('rank_badge_toggled', { on });
              await qc.invalidateQueries({ queryKey: qk.me });
            } catch {
              toast(copy.saveFailed);
            }
          }}
        />
      </div>
      {more && (
        <BottomSheet
          title={copy.rankMoreTitle}
          onClose={() => setMore(false)}
          actions={
            <Button
              variant="link"
              className="hg-btn--quiet hg-rankmore__close"
              onClick={() => setMore(false)}
            >
              {copy.rankMoreClose}
            </Button>
          }
        >
          {/* 2026-12-29 시안: 무엇을 무엇과 비교했는지 → 중간값의 뜻과 값 → 다음 구간의 기준 금액 → 출처 */}
          <div className="hg-stack hg-rankmore" style={{ gap: 'var(--space-3)' }}>
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.rankMoreCompare(band)}
            </p>
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.rankMoreMedian(money(RANK_BASIS.medianNet, masked))}
            </p>
            {next && (
              <p className="hg-help" style={{ margin: 0 }}>
                {copy.rankMoreNext(next.top, money(v.net + next.need, masked))}
              </p>
            )}
            <p className="hg-help" style={{ margin: 0 }}>
              {copy.rankBasis(RANK_BASIS.label, formatYm(RANK_BASIS.asOf.slice(0, 8) + '01'))}
            </p>
          </div>
        </BottomSheet>
      )}
      {/* 우리 구간(접근성·테스트용): 분포 그림과 같은 값 */}
      <span className="hg-sr">{copy.rankBracket(rankBracket(v.net))}</span>
    </div>
  );
  return <MainFrame sub="detail" current="assets" columns={[body]} />;
}

/** 저장한 순위(record_rank_view가 pair일 때 씀). 동의를 끄면 서버가 지움 */
function storedOf(me: Me | null): Shown | null {
  if (!me?.rank_month || me.rank_pct == null || me.rank_net == null) return null;
  return {
    pct: me.rank_pct,
    net: me.rank_net,
    open: rankTopOpen(me.rank_net),
    month: me.rank_month,
  };
}
