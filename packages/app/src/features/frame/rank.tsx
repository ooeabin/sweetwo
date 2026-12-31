import {
  fetchMe,
  fetchRankPair,
  fetchRankViewed,
  fetchSpace,
  qk,
  rankKeys,
  recordRankView,
  RankAdRequired,
  turnOnRankConsent,
  type Me,
} from '@sweetwo/api';
import {
  rankState,
  todayKst,
  type RankPairResponse,
  type RankState,
} from '@sweetwo/core';
import { HubRank, Modal, RankRow } from '@sweetwo/ui';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router-dom';
import { track } from '../../shared/analytics';
import { money, useMask } from '../../shared/mask';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { useNetWorth, type NetWorthView } from './data';

export const RANK_PATH = '/assets/rank';

/**
 * 순위로 가는 줄의 제목 한 벌(2026-12-21 사용자 결정 “또래 가구와 자산 비교해 보기랑 또래 가구와 자산 비교해 보기 같은 거지?
 * 하나로 통일” → “또래 가구와 자산 비교해 보기로 통일할까”): 홈 티저(H-17)와 자산 관리 순위 줄(F-01)이 같은 곳으로
 * 가는 같은 기능이라 말도 하나다(2026-12-29 시안으로 문구는 “우리 자산 비교하기”). 결과가 이미 있는 상태(“우리 자산 상위 38%예요” 등)는 값을 말하는 줄이라 그대로 둔다
 */
const rankTitle = copy.rankCompare;
/**
 * 순위 줄 제목 앞 그림(2026-12-21 사용자 결정 “앞에 이모지만 하나” → “또래 커플 모습으로, 온보딩 ‘결혼했어요’
 * 신랑 신부처럼”): 막대그래프 그림(hub-rank-chart)은 색 조합이 겉돌아 없애고 또래 커플 그림을 쓴다
 */
const RANK_ART = 'hub-rank-couple';

/** 순위 화면으로 넘기는 결과(광고를 본 뒤 기록한 값, 광고를 못 불러와 기록 없이 계산만 한 값) */
export interface RankNavState {
  fresh: RankPairResponse;
  adResult: AdResult;
}
export type AdResult = 'rewarded' | 'closed' | 'failed' | 'none';

/**
 * 자산 순위(06 7-8, 23 F-01 0번·F-08, 2026-12-30 사용자 승인 ‘순위 개인 동의’, 서버 20270224090000):
 * pair = 연결 + **본인** 동의 → 둘이 공유한(두 사람에게 공개된 보유 중) 항목만 합친 순위. 상대 동의는 보지 않는다.
 * 아니면 peer(또래 가구 중간값 한 줄, 광고 없음). 동의했어도 공유한 항목이 없으면 peer + shared_empty(0원 순위 없음).
 * 연결돼 있는데 아직 동의하지 않았으면 needConsent — 첫 비교 확인창(RankConsentModal)이 동의를 받는다.
 * pair 배너 상태: empty / unseen(본 적 없으면 첫 결과 무료) / seen(이번 달, 공유 순자산 그대로) / stale(‘새로 확인하기’ = 광고).
 * 저장 순위(rank_month·pct·net)는 서버 record_rank_view가 pair일 때만 씀. 숨김으로 바뀌거나 동의를 끄면 서버가 지움
 */
export function useRank(): {
  state: RankState;
  net: number;
  view: NetWorthView;
  pair: RankPairResponse;
  /** 본 적이 있나(rank_view). 없으면 첫 결과 무료 */
  viewed: boolean;
  me: Me;
  /** 연결 상태(동의 전·공유 없음이어도 비교 기준은 전체 가구) */
  connected: boolean;
  /** 연결돼 있고 아직 본인 동의 전(첫 비교 확인창에서 동의를 받음) */
  needConsent: boolean;
  /** 동의했고 입력한 항목도 있지만 둘에게 공개된 항목이 하나도 없음(“공유한 자산이 없어요”) */
  sharedEmpty: boolean;
  /** 홈 H-04 배지 “상위 n%”: (가) + ‘홈에 순위 표시’를 켰을 때만(기본 끔) */
  homeBadge: number | null;
} | null {
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const space = useQuery({ queryKey: qk.space, queryFn: fetchSpace });
  const nw = useNetWorth(true);
  const pair = useQuery({ queryKey: qk.rankPair, queryFn: fetchRankPair });
  const viewed = useQuery({ queryKey: qk.rankViewed, queryFn: fetchRankViewed });
  if (!me.data || !space.data || !nw || !pair.data || viewed.data === undefined) return null;
  const p = pair.data;
  const connected = space.data.couple_state === 'connected';
  const needConsent = connected && !me.data.rank_consent && p.mode === 'peer';
  const noShared = p.mode === 'peer' && p.shared_empty;
  // 문구 고르기용: 입력한 항목은 있는데 둘에게 공개된 것이 없음(아무것도 없으면 예전 ‘아직 입력한 자산이 없어요’)
  const sharedEmpty = noShared && !nw.empty;
  const net = p.mode === 'pair' ? p.net : nw.nw.net;
  const state = rankState({
    // 순위가 있으면 서버가 공유 항목이 있다고 확인한 것. 공유 항목이 없으면 빈 상태(0원 순위 없음)
    hasItems: p.mode === 'pair' || (!noShared && !nw.empty),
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
    connected,
    needConsent,
    sharedEmpty,
    homeBadge: p.mode === 'pair' && me.data.rank_badge_home ? stored : null,
  };
}

/**
 * 첫 비교 확인창 = 본인 동의(2026-12-30 사용자 승인, 23 F-08 ‘본인 동의’): 홈 H-17과 F-08 직접 진입이 같은 창을 쓴다.
 * “전체 가구와 비교할까요?” + 공유한 자산에서 부채를 빼고 숨긴 항목은 뺀다는 안내(+ 첫 결과 무료면 작은 회색 한 줄) → ‘동의하고 보기’ =
 * set_rank_consent(true)(나에게만). 동의 전에는 서버가 계산하지 않아 금액을 보이지 않는다. 동의하면 onDone(이동 등)
 */
export function RankConsentModal(props: {
  /** 첫 결과가 실제로 광고 없이 나오는 상태(본 적 없음)일 때만 “첫 비교는 광고 없이 볼 수 있어요.”. 다시 동의한 뒤에는 false */
  free: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const agree = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await turnOnRankConsent();
      track('rank_consent_given', {});
      await Promise.all(rankKeys.map((k) => qc.invalidateQueries({ queryKey: k })));
      props.onDone();
    } catch {
      toast(copy.rankFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={copy.rankSumTitle(false)}
      body={copy.rankConsentBody}
      note={props.free ? copy.rankConsentFree : undefined}
      confirmLabel={copy.rankConsentYes}
      cancelLabel={copy.rankAskNo}
      tone="primary"
      busy={busy}
      onConfirm={() => void agree()}
      onCancel={props.onCancel}
    />
  );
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

/**
 * 홈 자산 순위 티저(H-17, 2026-12-15 사용자 결정 “자산 관리·캘린더 영역 아래에 광고 보고 순위 알려 주는 것,
 * 그래프가 블러 처리된 영역이 있어서 클릭을 유도하면 좋을듯 / 자산 입력이 안 된 경우에는 입력 화면으로 이동하고
 * 된 경우에는 한번 확인받고 광고로”): 제목 “우리 자산 비교하기”(2026-12-21 F-01 순위 줄과 통일, 2026-12-29 시안으로 문구 바꿈)
 * + 비교 기준 한 줄(둘의 합 순위면 “전체 가구 기준”, 또래 가구 중간값만 보는 상태면 “또래 가구 기준”).
 *
 * - 자산이 하나도 없으면 → 자산 폴더 홈 + 폴더 고르기 시트(`/assets?add=asset`, 2026-12-30 F-03 화면 없앰), 광고 없음
 * - 연결 + 본인 동의 전 → **첫 비교 확인창 = 본인 동의**(RankConsentModal, 2026-12-30) → F-08
 * - 동의했지만 공유한 항목 없음 → “공유한 자산이 없어요” 알림창 → 자산 관리
 * - (나) 순위 없음(혼자 쓰기·미합류·해제 대기) → F-08 또래 중간값, 광고 없음
 * - 첫 결과(본 적 없음)와 이번 달에 이미 본 순위 → F-08, 광고 없음(첫 결과 무료는 ADR 0009 결정 11 그대로)
 * - 그 밖(지난번 값·다시 동의한 뒤) → **확인창** → 광고 → F-08
 *
 * 진짜 순위 숫자는 홈에 쓰지 않는다(설정 ‘홈에 순위 표시’를 켠 사람만 H-04 배지로 봄, 기본 끔).
 * 예전 흐린 맛보기 “상위 10%”는 진짜 값이 아닌 숫자라 2026-12-29 시안으로 없앴다. 버튼 이름은 제목으로 읽힌다
 */
export function HomeRankTeaser() {
  const r = useRank();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { masked } = useMask();
  // 2026-12-21 사용자 결정: 누르면 먼저 확인창 하나 — 입력한 게 없으면 ‘자산 관리로 가기’,
  // 있으면 비교에 쓸 순자산을 보여 주고(광고가 나오는 길이면 같은 창에서 광고도 알림) 확인하면 이동
  const [ask, setAsk] = useState<null | 'empty' | 'go' | 'ad' | 'consent'>(null);
  const [busy, setBusy] = useState(false);
  if (!r) return null;
  const s = r.state;
  const title = rankTitle;
  // 무엇과 비교하는지: 둘의 합 순위(전체 가구 분포)와 또래 가구 중간값 안내를 섞지 않는다.
  // 연결돼 있으면 동의 전·공유 없음(peer 응답)이어도 누르면 전체 가구 순위로 가므로 “전체 가구 기준”.
  // 또래는 미연결(혼자 쓰기·해제 대기) peer와 연령대 분포(basis age)일 때만
  const peer = r.pair.mode === 'peer' ? !r.connected : r.pair.basis === 'age';
  const sub = peer ? copy.rankBasisPeer : copy.rankBasisAll;
  const tap = (kind: 'empty' | 'unseen' | 'seen' | 'stale') =>
    track('rank_banner_tapped', { state: kind, entry: 'home' });
  // 자산이 하나도 없으면 순위를 만들 수 없다(23 F-08): 알림창으로 알리고 자산 관리(F-01)로 보낸다
  if (s.kind === 'empty')
    return (
      <>
        <HubRank
          title={title}
          sub={sub}
          label={title}
          onClick={() => {
            tap('empty');
            setAsk('empty');
          }}
        />
        {ask === 'empty' && (
          <Modal
            title={r.sharedEmpty ? copy.rankSharedEmptyTitle : copy.rankEmptyTitle}
            body={r.sharedEmpty ? copy.rankSharedEmptyBody : copy.rankEmptyBody}
            confirmLabel={copy.rankEmptyYes}
            cancelLabel={copy.rankAskNo}
            tone="primary"
            onConfirm={() => {
              setAsk(null);
              // 2026-12-30 F-03 화면 없앰: 폴더 홈에서 폴더 고르기 시트를 바로 연다
              nav('/assets?add=asset');
            }}
            onCancel={() => setAsk(null)}
          />
        )}
      </>
    );
  // 연결돼 있고 아직 동의 전: 첫 비교 확인창이 본인 동의(2026-12-30). 동의하면 F-08(첫 결과 무료는 그대로)
  if (r.needConsent)
    return (
      <>
        <HubRank
          title={title}
          sub={sub}
          label={title}
          onClick={() => {
            tap('unseen');
            setAsk('consent');
          }}
        />
        {ask === 'consent' && (
          <RankConsentModal
            free={!r.viewed}
            onDone={() => {
              setAsk(null);
              nav(RANK_PATH);
            }}
            onCancel={() => setAsk(null)}
          />
        )}
      </>
    );
  // 광고 없이 바로 F-08으로 가는 길: (나) 순위 없음, 첫 결과 무료, 이번 달에 이미 본 순위
  const plain =
    r.pair.mode === 'peer' || s.kind === 'seen' || (s.kind === 'unseen' && !r.viewed);
  if (plain)
    return (
      <>
        <HubRank
          title={title}
          sub={sub}
          label={title}
          onClick={() => {
            tap(s.kind === 'seen' ? 'seen' : 'unseen');
            setAsk('go');
          }}
        />
        {ask === 'go' && (
          <Modal
            title={copy.rankSumTitle(peer)}
            body={
              r.pair.mode === 'peer' ? copy.rankSumBodyPeer : copy.rankSumBody(money(r.net, masked))
            }
            confirmLabel={copy.rankSumYes}
            cancelLabel={copy.rankAskNo}
            tone="primary"
            onConfirm={() => {
              setAsk(null);
              nav(RANK_PATH);
            }}
            onCancel={() => setAsk(null)}
          />
        )}
      </>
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
        title={title}
        sub={sub}
        ad
        adLabel={copy.rankAd}
        // 광고가 나온다는 것은 누르기 전에 알려야 해서(AdMob 정책) 화면 읽기 이름에도 넣는다
        label={`${copy.rankAd}, ${title}`}
        onClick={() => {
          tap(s.kind === 'stale' ? 'stale' : 'unseen');
          setAsk('ad');
        }}
      />
      {ask === 'ad' && (
        <Modal
          title={copy.rankAskTitle}
          body={copy.rankSumBodyAd(
            masked ? null : money(r.net, false),
            r.pair.mode === 'pair' && r.pair.basis === 'age' && r.pair.band
              ? copy.rankAge[r.pair.band]
              : null,
          )}
          confirmLabel={copy.rankAskYes}
          cancelLabel={copy.rankAskNo}
          // 지우는 확인이 아니라 ‘광고를 볼까요?’라서 빨강이 아닌 주 버튼 색(design Modal.md)
          tone="primary"
          busy={busy}
          onConfirm={() => {
            setAsk(null);
            void withAd();
          }}
          onCancel={() => setAsk(null)}
        />
      )}
    </>
  );
}

/**
 * 자산 순위 줄(RankRow, 23 F-01 0번 v2.2): (나) “우리 자산 비교하기”(광고 없음) → F-08.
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
  // 자산이 없을 때(F-01 빈 상태, 2026-11-30 한 장 목록 뼈대): 채운 화면과 같은 이동 줄 “우리 자산 비교하기 ›” → F-08
  // (F-08은 자산이 없으면 순위 없이 “아직 입력한 자산이 없어요” + ‘자산 입력하고 순위 보기’, (나)는 중간값 한 줄. 예전 회색 보조 버튼)
  if (s.kind === 'empty')
    return (
      <RankRow
        title={rankTitle}
        art={RANK_ART}
        onClick={() => {
          tap('empty');
          nav(RANK_PATH);
        }}
      />
    );
  if (r.pair.mode === 'peer')
    return (
      <RankRow
        title={rankTitle}
        art={RANK_ART}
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
