import { Illustration, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useEffect, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { paths } from '../auth';
import { copy } from './copy';
import { saveMe, useJoinData } from './data';
import { markJoinAfter } from './join-after';
import { JOIN_REMOVED, joinChapter, joinPath, movedJoinScreen } from './join-step';
import { P02bPrefill } from './pages/p-02b-prefill';
import { P03Name } from './pages/p-03-name';
import { P05Salary } from './pages/p-05-salary';
import { P05bPayday } from './pages/p-05b-payday';
import { P09SavedSoFar } from './pages/p-09-saved-so-far';
import { P10Joined } from './pages/p-10-joined';
import { P11PushKinds } from './pages/p-11-push-kinds';

// /join/:screen → 합류 화면(18 P-02b~P-05b, P-09 모은 금액, P-10 축하, P-11 알림 종류. P-04·P-05c는 2026-11-30 없앰). 화면 id = 기획서 화면 ID(소문자).
const SCREENS: Record<string, () => ReactNode> = {
  'p-02b': () => <P02bPrefill />,
  'p-03': () => <P03Name />,
  'p-05': () => <P05Salary />,
  'p-05b': () => <P05bPayday />,
  'p-09': () => <P09SavedSoFar />,
  'p-10': () => <P10Joined />,
  'p-11': () => <P11PushKinds />,
};
/** 합류를 마친 뒤 화면(합류 중인지 따지지 않음) */
const AFTER = new Set(['p-09', 'p-10', 'p-11']);

/** 뺀 화면(P-03a, P-06, P-04, P-05c)에 멈춘 사람(이어하기): 화면을 그리지 않고 지금 흐름에서 그 앞 화면의 다음 화면으로 */
function Moved({ id }: { id: string }) {
  const d = useJoinData();
  if (!d.ready)
    return (
      <QuestionSkeleton chapter={joinChapter(JOIN_REMOVED[id] ?? 'p-03')} onBack={null} instant />
    );
  // 합류를 마친 계정은 홈(18 ‘뺀 화면에 멈춘 사람’, 2026-11-25)
  if (d.me?.onboarding_done_at) return <Navigate to="/" replace />;
  return <Navigate to={joinPath(movedJoinScreen(id) ?? 'p-03')} replace />;
}

export const isJoinScreen = (id: string) => id in SCREENS || id in JOIN_REMOVED;

/**
 * 합류가 끝난 초대(18 ‘합류 잡아 두기’, 2026-11-11 D1): 시작한 사람이 초대를 취소했거나 잡아 둔 24시간이 지남.
 * ‘코드 다시 입력하기’(P-01 코드 입력) / ‘내가 시작하기’(2026-12-07 ADR 0013, 예전 ‘혼자 시작하기’):
 * 온보딩을 마친 사람은 홈(게이트가 아직 혼자면 O-70으로 보냄), 아니면 온보딩 처음부터. 혼자 쓰는 공간은 만들지 않는다
 */
function JoinEnded() {
  const nav = useNavigate();
  const d = useJoinData();
  return (
    <QuestionLayout
      hero={<Illustration name="status-invite-blocked" className="hg-auth__art" />}
      title={copy.endedTitle}
      help={copy.endedHelp}
      center
      primary={{ label: copy.reenterCode }}
      onSubmit={() => nav(paths.joinCode, { state: { from: '/' } })}
      secondary={{
        label: copy.startSolo,
        onClick: () => {
          if (d.me?.onboarding_done_at) return nav('/', { replace: true });
          void saveMe({ onboarding_step: 'O-03' })
            .catch(() => undefined)
            .finally(() => nav('/onboarding/o-03', { replace: true }));
        },
      }}
    />
  );
}

/** 합류 중인지 먼저 확인(합류를 마치기 전 화면만). 끝난 초대면 안내 */
function Guard({ id, children }: { id: string; children: ReactNode }) {
  const d = useJoinData();
  const uid = d.me?.onboarding_done_at ? d.me.id : null;
  // 합류를 마친 뒤 화면이면 기억(다시 열면 여기부터, join-after.ts)
  useEffect(() => {
    if (uid) markJoinAfter(uid, id);
  }, [uid, id]);
  if (AFTER.has(id)) return <>{children}</>;
  // instant(2026-12-11 사용자 제보 “스켈레톤이 생겼다가 번쩍이면서 없어지고 다시 생기는”):
  // 가입을 막 마치고 들어오는 길이라 받아 둔 것이 없어 늘 서버를 한 번 다녀온다.
  // 0.3초 지연은 그만큼 빈 화면이 됐다가 뼈대가 뒤늦게 나타나 번쩍여 보인다(흐름 안 이동은 이미 받아 둬 뼈대 자체가 안 뜬다)
  if (!d.ready) return <QuestionSkeleton onBack={null} instant />;
  if (d.ended) return <JoinEnded />;
  return <>{children}</>;
}

export function JoinRoute() {
  const { screen = 'p-03' } = useParams();
  const render = SCREENS[screen];
  if (screen in JOIN_REMOVED) return <Moved key={screen} id={screen} />;
  return render ? (
    <div key={screen}>
      <Guard id={screen}>{render()}</Guard>
    </div>
  ) : (
    <Navigate to="/join/p-03" replace />
  );
}
