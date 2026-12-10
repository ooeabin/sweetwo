import type { ReactNode } from 'react';
import { useDelayed } from '@sweetwo/ui';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { track } from '../../shared/analytics';
import { LoadingFrame, queryFailed, RouteLoadingFrame, ScreenTransition } from '../frame';
import { isJoinScreen } from '../pairing';
import { useMe, useSpace } from './data';
import { current, FIRST } from './flow';
import { justFinishedTo } from './step';
import { O03MyNickname } from './pages/o-03-my-nickname';
import { O11Relation } from './pages/o-11-relation';
import { O12RelationDate } from './pages/o-12-relation-date';
import { O12bWeddingDate } from './pages/o-12b-wedding-date';
import { O31Salary } from './pages/o-31-salary';
import { O32Payday } from './pages/o-32-payday';
import { O55Push } from './pages/o-55-push';
import { O70Waiting, WAITING_PATH } from './pages/o-70-waiting';

// /onboarding/:screen → 화면 파일. 화면 id = 기획서 화면 ID(소문자).
// 2026-11-10 QA 2구간: O-10·O-12·O-13을 뺌(O-12는 2026-11-30 두 사람 날짜로 다시 씀), 2026-11-13 O-06 초대 화면을 뺌, 2026-11-30 O-30·O-30b·O-30c를 뺌(옛 주소와 멈춘 기록은 flow.ts current로 옮김).
// O-07 초대 시트(/welcome)는 2026-12-07 ADR 0013으로 없앰(초대는 합류 대기 O-70이 맡음).
// O-60 준비 끝은 2026-12-10 사용자 결정으로 없앰: O-55에서 바로 합류 대기 O-70으로 간다(flow.ts current가 옛 주소를 O-55로 옮김)
const SCREENS: Record<string, () => ReactNode> = {
  'o-03': () => <O03MyNickname />,
  'o-11': () => <O11Relation />,
  'o-12': () => <O12RelationDate />,
  'o-12b': () => <O12bWeddingDate />,
  'o-31': () => <O31Salary />,
  'o-32': () => <O32Payday />,
  'o-55': () => <O55Push />,
};

/** 합류 대기(O-70)는 온보딩을 **마친 뒤**의 자리라 SCREENS(이어하기 단계)와 따로 둔다(ADR 0013 결정 1) */
const WAITING_SCREEN = 'o-70';

export const isOnboardingScreen = (id: string) => current(id) in SCREENS;

// 온보딩 화면을 마지막으로 본 시각(분석 onboarding_resumed hours_since_last). 이 기기에만
const SEEN_KEY = 'sweetwo.onboardingSeenAt';
const markSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {
    /* 기억 못 해도 됨 */
  }
};
const hoursSinceSeen = () => {
  try {
    const t = Number(localStorage.getItem(SEEN_KEY));
    return t ? Math.max(0, Math.floor((Date.now() - t) / 3_600_000)) : 0;
  } catch {
    return 0;
  }
};

export function OnboardingRoute() {
  const { screen = FIRST } = useParams();
  const me = useMe();
  markSeen();
  // 합류 대기(O-70, 2026-12-07 ADR 0013): 온보딩을 마쳤고 아직 둘이 아닐 때만 보인다
  if (screen === WAITING_SCREEN) {
    if (!me.data) return null;
    return me.data.onboarding_done_at ? <O70Waiting /> : <Navigate to="/onboarding/resume" replace />;
  }
  // 온보딩을 마친 뒤 뒤로(하드웨어 뒤로, 웹뷰 기록)로 돌아오면 홈으로(2026-11-10 S2-01: 끝난 온보딩 화면을 다시 열지 않음).
  // 예전 예외(첫 저금 W-11a에서 뒤로 오면 O-60을 다시 보여 줌, 2026-11-17)는 2026-12-07 ADR 0013으로 없앰
  if (me.data?.onboarding_done_at) return <Navigate to={justFinishedTo() ?? '/'} replace />;
  // /onboarding/resume(홈 띠 waiting_joiner, core pickTopTask): 가장 멀리 간 화면으로(2026-11-13)
  if (screen === 'resume') {
    if (me.isLoading) return null;
    const at = current(me.data?.onboarding_step ?? FIRST);
    return <Navigate to={`/onboarding/${isOnboardingScreen(at) ? at : FIRST}`} replace />;
  }
  if (current(screen) !== screen) return <Navigate to={`/onboarding/${current(screen)}`} replace />;
  const render = SCREENS[screen];
  // 질문 사이도 앱의 다른 화면과 같은 전환(2026-12-10 사용자 제보 “가입 → 온보딩이 순식간에 전환됨”):
  // ‘다음’은 옆에서 밀려 들어오고 뒤로는 반대로. 가입에서 올 때는 A-05가 state.enter로 방향을 준다
  return render ? (
    <ScreenTransition>
      <div key={screen}>{render()}</div>
    </ScreenTransition>
  ) : (
    <Navigate to={`/onboarding/${FIRST}`} replace />
  );
}

// 이번 실행에서 이어하기를 이미 기록했는지(앱을 다시 열 때만 한 번)
let resumed = false;

/**
 * 온보딩을 마치지 않았으면 가장 멀리 간 화면으로 바로(이어하기, 2026-11-10 Q4: “이어서 할까요?” 질문 화면은 없앰).
 * 예전 O-06·O-07에 멈춘 사람은 O-11로(flow current). 모르는 화면 ID면 그대로 둔다
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const space = useSpace();
  const loc = useLocation();
  // 공간을 기다리는 동안 0.3초가 넘었는지(그 전에는 아무것도 그리지 않는다, 2026-12-08)
  const slow = useDelayed();
  // 모든 화면을 감싸는 문이라 어느 화면인지는 주소로(2026-11-25 구역 7: 빈 화면 대신 화면 모양 뼈대, 0.3초 안이면 아무것도 안 보임).
  // 계정을 못 받았고 받아 둔 것도 없으면(서버 오류) 같은 틀에 오류 + 다시 시도(13 공통 상태 7번)
  if (!me.data && (me.isLoading || me.isError))
    return <RouteLoadingFrame failed={queryFailed(me)} onRetry={() => void me.refetch()} />;
  // 2026-12-08 사용자 제보 “로그인하면 홈이 살짝 보였다가 ‘파트너를 기다리고 있어요’로 넘어감”:
  // 온보딩을 마친 사람을 홈으로 보낼지 합류 대기(O-70)로 보낼지는 공간을 받아야 정해진다.
  // 계정만 받고 공간을 기다리지 않아 홈 틀(회색 바탕 + 워드마크 머리)을 그렸다가 넘기고 있었다.
  // 어디로 갈지 모르는 동안에는 **홈 틀을 그리지 않는다**: 0.3초 안이면 아무것도 안 그리고(거의 늘 이쪽이라
  // 깜빡임 없이 넘어감), 늦어지면 홈이 아닌 흰 바탕 뼈대로 기다린다(13 공통 상태 5번, 2026-11-25 구역 7)
  if (me.data?.onboarding_done_at && !space.data && (space.isLoading || space.isError))
    return slow ? (
      <LoadingFrame
        current={null}
        sub="detail"
        failed={queryFailed(space)}
        onRetry={() => void space.refetch()}
      />
    ) : null;
  const step = current(me.data?.onboarding_step ?? FIRST);
  const open = !!me.data && !me.data.onboarding_done_at;
  if (open && isOnboardingScreen(step) && space.isLoading) return <RouteLoadingFrame />;
  const to =
    open && isOnboardingScreen(step)
      ? `/onboarding/${step}`
      : open && isJoinScreen(step)
        ? `/join/${step}`
        : null;
  if (!to) {
    // 앱은 둘이어야 시작한다(2026-12-07 ADR 0013 결정 1): 온보딩을 마쳤어도 아직 합류 전이면 홈이 아니라 O-70.
    // 연결을 끊고 혼자 쓰는 사람(solo)·해제 대기는 그대로 앱을 쓴다(결정 2).
    // 설정·내 정보는 대기 중에도 열린다(갇히는 사람이 없게, O-70 ‘설정 보기’가 여는 곳)
    if (
      me.data?.onboarding_done_at &&
      space.data?.couple_state === 'not_joined' &&
      !loc.pathname.startsWith('/settings')
    )
      return <Navigate to={WAITING_PATH} replace />;
    // 화면 전환(2026-12-08): 앱 화면을 모두 감싸는 칸이 화면이 바뀌어도 그대로 남아 전환을 끝까지 보여 준다
    return <ScreenTransition>{children}</ScreenTransition>;
  }
  if (!resumed && step !== FIRST && isOnboardingScreen(step)) {
    resumed = true;
    track('onboarding_resumed', {
      screen_id: step.toUpperCase(),
      hours_since_last: hoursSinceSeen(),
    });
  }
  return <Navigate to={to} replace />;
}
