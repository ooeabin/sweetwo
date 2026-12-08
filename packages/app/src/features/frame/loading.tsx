import { Skel, SkelRows, type AppTab } from '@sweetwo/ui';
import { useLocation } from 'react-router-dom';
import { MainFrame } from './frame';
import { LoadErrorCard } from './load-error';

/**
 * 뼈대 모양(docs/design/components/Skeleton.md). 2026-11-04 화면 모양별:
 * list = 설정·상세 하위(머리 + 줄 카드), home = 홈(숫자 자리 + 카드), cards = 그 밖.
 * 2026-11-06 화면 제목 줄(page)이 따로 있는 화면의 본문만: rows = 줄 카드(자산·부채, 캘린더 목록),
 * tiles = 요약 카드 + 2열 타일, calendar = 달력 카드 + 줄 카드(Y-04)
 */
export type SkelShape = 'list' | 'home' | 'cards' | 'rows' | 'tiles' | 'calendar' | 'paper';

const card = (k: string) => (
  <div key={k} className="hg-card hg-stack" aria-hidden="true">
    <Skel h="var(--space-5)" w="40%" />
    <Skel h="var(--space-3)" />
    <Skel h="var(--space-3)" w="70%" />
  </div>
);

const rows = (
  <>
    <SkelRows rows={[[56, 72], [120], [72, 120]]} />
    <SkelRows
      rows={[
        [80, 96],
        [96, 80],
        [64, 72],
      ]}
    />
  </>
);

function shapeBody(s: SkelShape) {
  switch (s) {
    case 'list':
      return (
        <>
          <Skel h="var(--space-6)" w="40%" style={{ alignSelf: 'center' }} />
          {rows}
        </>
      );
    case 'rows':
      return rows;
    case 'home':
      // 2026-11-09 홈 허브 모양: 큰 상자(다음 월급날 + 막대) + 반 칸 타일 둘
      return (
        <div className="hg-hub" aria-hidden="true">
          <div className="hg-card hg-stack hg-hub__wide">
            <Skel w={120} />
            <Skel w={160} h={28} />
            <Skel h={10} round />
            <SkelRowsInline />
          </div>
          {['a', 'b'].map((k) => (
            <div key={k} className="hg-card hg-stack" style={{ minHeight: 164 }}>
              <Skel w="60%" h={18} />
              <Skel w="40%" />
            </div>
          ))}
        </div>
      );
    case 'tiles':
      return (
        <>
          <div className="hg-card hg-stack" aria-hidden="true">
            <Skel w="60%" />
            <Skel w={96} h="var(--space-3)" />
          </div>
          <div className="hg-goaltiles" aria-hidden="true">
            {['a', 'b', 'c', 'd'].map((k) => (
              <div key={k} className="hg-goaltile">
                <Skel h="auto" style={{ aspectRatio: '4 / 3', borderRadius: 0 }} />
                <div
                  className="hg-stack"
                  style={{ gap: 'var(--space-2)', padding: 'var(--space-3)' }}
                >
                  <Skel w="70%" />
                  <Skel w="40%" h="var(--space-3)" />
                </div>
              </div>
            ))}
          </div>
        </>
      );
    case 'paper':
      // W-02 이번 달 월급 체크(2026-12-04 종이 체크리스트, 2026-12-08 뼈대 모양 점검):
      // 회색 바탕 위 흰 종이 한 장 — 날짜 알약 + 큰 금액 + 밑줄 탭 + 확인 줄.
      // 종이와 줄은 **실제 화면과 같은 클래스**라 내용이 들어올 때 자리가 튀지 않는다
      return (
        <div className="hg-skelpaper" aria-hidden="true">
          <Skel w={96} h={32} round />
          <Skel w={200} h={28} style={{ marginTop: 'var(--space-3)' }} />
          <Skel w={160} h={18} style={{ marginTop: 'var(--space-5)' }} />
          <div className="hg-checklist__list" style={{ marginTop: 'var(--space-2)' }}>
            {['a', 'b', 'c', 'd', 'e'].map((k) => (
              <div key={k} className="hg-skelpaper__row">
                <Skel w={24} h={24} />
                <Skel w="40%" />
                <Skel w={88} />
              </div>
            ))}
          </div>
        </div>
      );
    case 'calendar':
      return (
        <>
          <div className="hg-card hg-stack" aria-hidden="true">
            <Skel w="30%" h={18} />
            <Skel h={320} />
          </div>
          <SkelRows rows={[[120, 72], [96]]} />
        </>
      );
    default:
      return [card('a'), card('b')];
  }
}

/**
 * 본문 뼈대. 화면 제목 줄이나 탭은 그대로 두고 본문 자리에만 쓸 때.
 * 2026-12-08: 0.3초 기다렸다 그리던 것을 **바로 그리게** 바꿨다. 이 틀은 받아 둔 데이터가 없을 때만
 * 그려지므로(있으면 화면이 바로 나온다) 기다리는 동안 머리만 있는 **빈 틀**이 0.3초 보였고,
 * 빈 틀 → 뼈대 → 내용으로 상태가 세 번 바뀌어 화면 이동이 어색했다. 들어올 자리를 처음부터 잡아 준다
 */
export function SkelBody({ shape }: { shape: SkelShape }) {
  return (
    <div className="hg-stack" aria-busy="true">
      {shapeBody(shape)}
    </div>
  );
}

/**
 * 못 받음(받아 둔 데이터도 없음, 13 공통 상태 7번): 한 번이라도 요청이 실패했으면(다시 시도하는 중이어도) 오류 카드를 먼저 보임.
 * 다시 시도가 성공하면 카드는 저절로 사라지고 화면이 나옴
 */
export const queryFailed = (q: {
  data: unknown;
  failureCount: number;
  errorUpdateCount: number;
  isFetching: boolean;
}) => !q.data && (q.failureCount > 0 || (q.errorUpdateCount > 0 && !q.isFetching));

/**
 * 불러오는 중(19 예외, 13 공통 상태 5번): 실제 화면 모양 뼈대(2026-12-08부터 기다림 없이 바로).
 * failed면(7번, 2026-11-25 구역 7 CS-07) 같은 앱 틀 안 본문 자리에 “잠시 문제가 생겼어요” + ‘다시 시도’(onRetry).
 * 뼈대와 오류가 같은 틀 한 벌이라 다시 시도해도 틀이 다시 만들어지지 않음(만들어지며 또 요청하는 되풀이 없음)
 */
export function LoadingFrame({
  current,
  sub,
  shape,
  tone,
  failed,
  onRetry,
}: {
  current: AppTab | null;
  /** 상세·설정 하위 화면(앱 머리 없이 ‹ 제목) */
  sub?: 'detail' | 'settings';
  shape?: SkelShape;
  /** 회색 바탕 화면(홈 말고도 W-02·W-01t, 2026-12-08 뼈대 모양 점검). 넘기지 않으면 홈만 회색 */
  tone?: 'alt';
  /** 못 받음(받아 둔 것도 없음): 뼈대 대신 오류 카드 */
  failed?: boolean;
  onRetry?: () => void;
}) {
  const s = shape ?? (sub ? 'list' : current === 'month' ? 'home' : 'cards');
  // 바탕은 실제 화면과 같아야 한다(2026-12-08): 홈·W-02·W-01t는 회색, 그 밖은 흰 바탕.
  // 달라지면 내용이 들어오는 순간 바탕색이 바뀌어 번쩍인다(2026-11-24 사용자 결정 ‘홈 빼고 흰 바탕’)
  const alt = tone ?? (!sub && current === 'month' ? 'alt' : undefined);
  return (
    <MainFrame
      current={current}
      sub={sub}
      tone={alt}
      columns={[
        failed && onRetry ? (
          <LoadErrorCard key="l" onRetry={onRetry} />
        ) : (
          <SkelBody key="l" shape={s} />
        ),
      ]}
    />
  );
}

/**
 * 화면 문(OnboardingGate)이 계정을 처음 받는 동안(13 공통 상태 5번, 2026-11-25 구역 7 CS-05): 빈 화면 대신 주소로 알 수 있는 화면 모양 뼈대.
 * 탭 첫 화면(홈·월급·자산 관리·캘린더)은 그 탭 모양, 그 밖은 상세 모양. 못 받으면(failed) 같은 틀에 오류 + 다시 시도
 */
export function RouteLoadingFrame({ failed, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  const { pathname } = useLocation();
  const p = { failed, onRetry };
  if (pathname === '/') return <LoadingFrame current="month" {...p} />;
  // 월급 탭(2026-12-08 뼈대 모양 점검): W-02는 회색 바탕 위 종이 한 장, W-01t는 회색 바탕 위 템플릿 상자들,
  // 영수증(W-01, /salary/plan/:id)만 흰 바탕
  if (pathname === '/salary')
    return <LoadingFrame current="salary" shape="paper" tone="alt" {...p} />;
  if (pathname === '/salary/plan')
    return <LoadingFrame current="salary" shape="cards" tone="alt" {...p} />;
  if (pathname.startsWith('/salary/plan'))
    return <LoadingFrame current="salary" shape="cards" {...p} />;
  if (pathname === '/assets') return <LoadingFrame current="assets" shape="cards" {...p} />;
  if (pathname === '/calendar') return <LoadingFrame current="calendar" shape="calendar" {...p} />;
  return (
    <LoadingFrame
      current={null}
      sub={pathname.startsWith('/settings') ? 'settings' : 'detail'}
      {...p}
    />
  );
}

function SkelRowsInline() {
  return (
    <>
      <div className="hg-skelcard__row">
        <Skel w={100} />
        <Skel w={70} />
      </div>
      <div className="hg-skelcard__row">
        <Skel w={120} />
        <Skel w={60} />
      </div>
    </>
  );
}
