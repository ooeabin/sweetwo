import {
  fetchMe,
  fetchRankPair,
  fetchRankViewed,
  qk,
  rankKeys,
  recordRankView,
  RankAdRequired,
  type Me,
} from '@sweetwo/api';
import { rankState, todayKst, type RankPairResponse, type RankState } from '@sweetwo/core';
import { Distribution, HubRank, Modal, RankRow } from '@sweetwo/ui';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router-dom';
import { track } from '../../shared/analytics';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { useNetWorth, type NetWorthView } from './data';

export const RANK_PATH = '/assets/rank';

/** 순위 화면으로 넘기는 결과(광고를 본 뒤 기록한 값, 광고를 못 불러와 기록 없이 계산만 한 값) */
export interface RankNavState {
  fresh: RankPairResponse;
  adResult: AdResult;
}
export type AdResult = 'rewarded' | 'closed' | 'failed' | 'none';

/**
 * 자산 순위 v2.2(06 7-8, 23 F-01 0번·F-08, ADR 0009 결정 11):
 * pair = 연결 + 두 사람 모두 동의 → 둘의 합 순위. 아니면 peer(또래 가구 중간값 한 줄, 광고 없음).
 * pair 배너 상태: empty / unseen(본 적 없으면 첫 결과 무료) / seen(이번 달, 둘의 합 그대로) / stale(‘새로 확인하기’ = 광고).
 * 저장 순위(rank_month·pct·net)는 서버 record_rank_view가 pair일 때만 씀. 동의를 끄면 서버가 지움
 */
export function useRank(): {
  state: RankState;
  net: number;
  view: NetWorthView;
  pair: RankPairResponse;
  /** 본 적이 있나(rank_view). 없으면 첫 결과 무료 */
  viewed: boolean;
  me: Me;
  /** 홈 H-04 배지 “상위 n%”: (가) + ‘홈에 보여 주기’를 켰을 때만(기본 끔) */
  homeBadge: number | null;
} | null {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const nw = useNetWorth(true);
  const pair = useQuery({ queryKey: qk.rankPair, queryFn: fetchRankPair });
  const viewed = useQuery({ queryKey: qk.rankViewed, queryFn: fetchRankViewed });
  if (!me.data || !nw || !pair.data || viewed.data === undefined) return null;
  const p = pair.data;
  const net = p.mode === 'pair' ? p.net : nw.nw.net;
  const state = rankState({
    hasItems: !nw.empty,
    net,
    thisMonth: `${todayKst().slice(0, 7)}-01`,
    seen:
      p.mode === 'pair'
        ? { month: me.data.rank_month, pct: me.data.rank_pct, net: me.data.rank_net }
        : { month: null, pct: null, net: null },
  });
  const stored = state.kind === 'seen' || state.kind === 'stale' ? state.pct : null;
  return {
    state,
    net,
    view: nw,
    pair: p,
    viewed: viewed.data,
    me: me.data,
    homeBadge: p.mode === 'pair' && me.data.rank_badge_home ? stored : null,
  };
}

// 모바일 앱이면 보상형 광고(ADR 0006·0009, 비맞춤형). 브라우저(브리지 없음, 개발·e2e)는 'none', 못 불러오면 'failed'
async function watchAd(): Promise<AdResult> {
  const ads = typeof window !== 'undefined' ? window.sweetwo?.ads : undefined;
  if (!ads) return 'none';
  try {
    return await ads.rewarded();
  } catch {
    return 'failed';
  }
}

/**
 * ‘새로 확인하기’(광고 뒤 순위, 23 F-08 v2.2): 끝까지 보면 서버에 기록(paid_by_ad) → F-08.
 * 닫으면 Toast. 광고를 못 불러오거나 브리지가 없으면 광고 없이 바로 결과(34 출시 체크): 서버는 광고 없는 두 번째
 * 기록을 받지 않아 기록 없이 지금 값만 보여 줌(저장 순위·홈 배지는 그대로)
 */
export async function refreshRankWithAd(nav: NavigateFunction, qc: QueryClient) {
  const ad = await watchAd();
  track('rank_ad_result', { result: ad, platform: window.sweetwo?.platform ?? 'web' });
  if (ad === 'closed') return toast(copy.rankAdClosed);
  try {
    const fresh = ad === 'rewarded' ? await recordRankView(true) : await fetchRankPair();
    await Promise.all(rankKeys.map((k) => qc.invalidateQueries({ queryKey: k })));
    const state: RankNavState = { fresh, adResult: ad };
    nav(RANK_PATH, { state });
  } catch {
    toast(copy.rankFailed);
  }
}

/** 첫 결과(광고 없음): 서버가 첫 기록만 광고 없이 받음. 이미 본 적이 있으면 RankAdRequired */
export async function recordFirstRank(qc: QueryClient) {
  const r = await recordRankView(false);
  await Promise.all(rankKeys.map((k) => qc.invalidateQueries({ queryKey: k })));
  return r;
}
export { RankAdRequired };

/** 홈 티저 그림의 ‘우리’ 위치: 진짜 값이 아니라 곡선을 보여 주려고 둔 장식 값(흐려서 읽히지 않음) */
const TEASER_PERCENTILE = 62;

/**
 * 홈 자산 순위 티저(H-17, 2026-12-15 사용자 결정 “자산 관리·캘린더 영역 아래에 광고 보고 순위 알려 주는 것,
 * 그래프가 블러 처리된 영역이 있어서 클릭을 유도하면 좋을듯 / 자산 입력이 안 된 경우에는 입력 화면으로 이동하고
 * 된 경우에는 한번 확인받고 광고로”): 흐릿한 분포 그림 + 안내 한 줄.
 *
 * - 자산이 하나도 없으면 → 자산 입력 F-03(`/assets/new`), 광고 없음
 * - (나) 순위 없음(동의 전·혼자 쓰기) → F-08 또래 중간값, 광고 없음
 * - 첫 결과(본 적 없음)와 이번 달에 이미 본 순위 → F-08, 광고 없음(첫 결과 무료는 ADR 0009 결정 11 그대로)
 * - 그 밖(지난번 값·다시 동의한 뒤) → **확인창** → 광고 → F-08
 *
 * 순위 숫자는 홈에 쓰지 않는다(설정 ‘홈에 보여 주기’를 켠 사람만 H-04 배지로 봄, 기본 끔)
 */
export function HomeRankTeaser() {
  const r = useRank();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!r) return null;
  const s = r.state;
  const chart = (
    <Distribution
      chartOnly
      percentile={TEASER_PERCENTILE}
      axis={copy.rankAxis}
      youLabel={copy.rankYou}
    />
  );
  const tap = (kind: 'empty' | 'unseen' | 'seen' | 'stale') =>
    track('rank_banner_tapped', { state: kind, entry: 'home' });
  // 자산이 하나도 없으면 순위를 만들 수 없다(23 F-08): 바로 자산 입력 화면으로
  if (s.kind === 'empty')
    return (
      <HubRank
        chart={chart}
        title={copy.rankHomeEmpty}
        action={copy.rankHomeEmptyCta}
        onClick={() => {
          tap('empty');
          nav('/assets/new');
        }}
      />
    );
  // 광고 없이 바로 F-08으로 가는 길: (나) 순위 없음, 첫 결과 무료, 이번 달에 이미 본 순위
  const plain =
    r.pair.mode === 'peer'
      ? { title: copy.rankHomePeer, action: copy.rankPeer, state: 'unseen' as const }
      : s.kind === 'seen'
        ? { title: copy.rankQ, action: copy.rankHomeSeen, state: 'seen' as const }
        : s.kind === 'unseen' && !r.viewed
          ? { title: copy.rankQ, action: copy.rankCheck, state: 'unseen' as const }
          : null;
  if (plain)
    return (
      <HubRank
        chart={chart}
        title={plain.title}
        action={plain.action}
        onClick={() => {
          tap(plain.state);
          nav(RANK_PATH);
        }}
      />
    );
  // 광고가 나오는 길: 누르면 먼저 확인창(2026-12-15 사용자 결정), 확인하면 광고 → F-08
  const withAd = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await refreshRankWithAd(nav, qc);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <HubRank
        chart={chart}
        title={copy.rankQ}
        action={s.kind === 'stale' ? copy.rankRefresh : copy.rankCheck}
        ad
        adLabel={copy.rankAd}
        onClick={() => {
          tap(s.kind === 'stale' ? 'stale' : 'unseen');
          setAsk(true);
        }}
      />
      {ask && (
        <Modal
          title={copy.rankAskTitle}
          body={copy.rankAskBody}
          confirmLabel={copy.rankAskYes}
          cancelLabel={copy.rankAskNo}
          // 지우는 확인이 아니라 ‘광고를 볼까요?’라서 빨강이 아닌 주 버튼 색(design Modal.md)
          tone="primary"
          busy={busy}
          onConfirm={() => {
            setAsk(false);
            void withAd();
          }}
          onCancel={() => setAsk(false)}
        />
      )}
    </>
  );
}

/**
 * 자산 순위 줄(RankRow, 23 F-01 0번 v2.2): (나) “또래 가구 중간값 보기”(광고 없음) → F-08.
 * (가) 본 적 없음 = “확인하기”(광고 없음, 첫 결과 무료) → F-08, 이번 달 봄 = 바로 F-08,
 * 지난번 값·다시 동의한 뒤 = ‘광고’ 표시 + “새로 확인하기”/“확인하기” → 광고 → F-08. 자산이 없으면 누를 수 없음
 */
export function RankBanner() {
  const r = useRank();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!r) return null;
  const s = r.state;
  const tap = (kind: 'empty' | 'unseen' | 'seen' | 'stale') =>
    track('rank_banner_tapped', { state: kind, entry: 'assets' });
  // 자산이 없을 때(F-01 빈 상태, 2026-11-30 한 장 목록 뼈대): 채운 화면과 같은 이동 줄 “또래 가구 중간값 보기 ›” → F-08
  // (F-08은 자산이 없으면 순위 없이 “아직 입력한 자산이 없어요” + ‘자산 입력하고 순위 보기’, (나)는 중간값 한 줄. 예전 회색 보조 버튼)
  if (s.kind === 'empty')
    return (
      <RankRow
        title={copy.rankPeer}
        onClick={() => {
          tap('empty');
          nav(RANK_PATH);
        }}
      />
    );
  if (r.pair.mode === 'peer')
    return (
      <RankRow
        title={copy.rankPeer}
        onClick={() => {
          tap('unseen');
          nav(RANK_PATH);
        }}
      />
    );
  const withAd = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await refreshRankWithAd(nav, qc);
    } finally {
      setBusy(false);
    }
  };
  if (s.kind === 'seen')
    return (
      <RankRow
        title={copy.rankSeen(s.pct, r.pair.top_open)}
        action={copy.rankSeenMore(Number(s.month.slice(5, 7)))}
        onClick={() => {
          tap('seen');
          nav(RANK_PATH);
        }}
      />
    );
  if (s.kind === 'unseen' && !r.viewed)
    return (
      <RankRow
        title={copy.rankQ}
        action={copy.rankCheck}
        onClick={() => {
          tap('unseen');
          nav(RANK_PATH);
        }}
      />
    );
  return (
    <RankRow
      title={s.kind === 'stale' ? copy.rankStale(s.pct) : copy.rankQ}
      action={s.kind === 'stale' ? copy.rankRefresh : copy.rankCheck}
      ad
      adLabel={copy.rankAd}
      onClick={() => {
        tap(s.kind === 'stale' ? 'stale' : 'unseen');
        void withAd();
      }}
    />
  );
}
