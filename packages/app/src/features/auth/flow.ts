import { fetchLoginState, noteDevice, noteLogin } from '@sweetwo/api';
import type { AuthProvider } from '@sweetwo/core';
import { track } from '../../shared/analytics';
import { copy } from './copy';
import { prefs } from './prefs';
import { session } from './session';
import { signOut } from './sign-out';
import { useAuthStore } from './store';

export const paths = {
  start: '/start', // O-01
  login: '/login', // A-02
  joinCode: '/i', // P-01 코드 직접 입력
  wait: '/login/wait', // A-03
  email: '/signup/email', // A-04
  terms: '/signup/terms', // A-05
  pinSetup: '/lock/setup', // A-06 설정
  expired: '/session-expired', // A-08
  newDevice: '/new-device', // A-08 새 기기 알림(/new-device/:session)
  reconsent: '/terms/update', // A-05r 약관 개정 재동의·마케팅 재확인
  callback: '/auth/callback',
  restore: '/account/restore', // A-02 ‘계정 삭제를 취소할까요?’
  home: '/', // 이번 달(온보딩이 생기면 멈춘 화면부터)
  onboarding: '/onboarding/o-03', // O-03 온보딩 첫 화면(가입 직후 바로. 홈을 거치면 홈 틀이 한 번 그려짐)
  waiting: '/onboarding/o-70', // O-70 합류 대기(ADR 0013 결정 1, 온보딩을 마쳤는데 아직 혼자)
} as const;

/** A-02로 갈 때 넘기는 안내 */
/** notice: 버튼 위 띠(남아 있음). toast: true면 버튼 위 알약 토스트로 4초만(취소, 실패 같은 결과 안내). conflict: 가입한 방법 버튼에 말풍선 */
export type LoginNotice = { notice?: string; toast?: boolean; conflict?: AuthProvider };
/** A-02가 A-03에 넘겨 실패·취소 때 그대로 돌려받는 것(초대 문구, 뒤로, 진입, 2026-11-10) */
export type LoginEntryState = {
  fromStart?: boolean;
  entry?: 'first_run' | 'revisit' | 'invite' | 'session_expired';
  inviter?: string;
};

// A-03 대기 화면이 떠 있는지. 떠 있으면 로그인 결과는 A-03이 받고, 없으면(Android 뒤로로 나간 사이 로그인이 끝남) A-01이 받음
let waitOpen = false;
export const setWaitScreenOpen = (on: boolean) => {
  waitOpen = on;
};
export const isWaitScreenOpen = () => waitOpen;

/** 로그인이 끝난 뒤(또는 세션이 있는 재방문) 어디로 갈지. provider는 방금 누른 버튼. */
export async function routeAfterLogin(
  provider?: AuthProvider,
): Promise<{ to: string; state?: LoginNotice }> {
  const s = await fetchLoginState(provider);
  if (s.state === 'provider_conflict') {
    // 자동 합치기 없음: 이 로그인은 버리고 가입한 방법을 알려 준다
    await signOut();
    if (provider) track('login_failed', { method: provider, reason: 'email_conflict' });
    return {
      to: paths.login,
      state: { notice: copy.emailConflict(s.provider), conflict: s.provider },
    };
  }
  if (s.state === 'new') {
    // 실행(재방문) 때 가입을 끝내지 않은 세션이면 가입 취소로 보고 A-02부터(15 A-04 ‘뒤로·앱 종료: 가입 취소’, 2026-11-10).
    // 서버는 24시간 지난 미가입 계정을 지움(purge_abandoned_signups)
    if (!provider) {
      await signOut();
      return { to: paths.login };
    }
    await forgetOtherAccountPin();
    prefs.setLastProvider(provider);
    useAuthStore.getState().startSignup(provider);
    return { to: s.needs_email ? paths.email : paths.terms };
  }
  await forgetOtherAccountPin();
  if (provider) prefs.setLastProvider(provider);
  // 삭제 요청 30일 안 계정: “계정 삭제를 취소할까요?”
  if (s.state === 'deletion_requested') return { to: paths.restore };
  // existing: 다른 기기에 로그인돼 있으면 서버가 ‘새 기기에서 로그인했어요’ 알림·메일(15 A-08 4번)
  void noteLogin().catch(() => undefined);
  // 앱 기기 기록(AD-16). 웹(개발·e2e)은 기록 안 함
  const b = session.bridge;
  const pf = session.platform;
  if (b && pf !== 'web' && /^\d+\.\d+\.\d+$/.test(b.appVersion))
    void noteDevice(prefs.installId(), pf, b.appVersion).catch(() => undefined);
  // 합류를 마쳤지만 P-09·P-10·P-11을 아직 끝내지 않음(그 사이 앱을 닫음): 그 화면부터. A-06은 P-11 뒤(2026-11-16 r5 A1)
  if (s.onboarding_done) {
    const after = prefs.joinAfter(await session.userId().catch(() => null));
    if (after) return { to: `/join/${after}` };
  }
  // 첫 저금(W-11)·초대 시트(O-07) 이어하기(2026-11-16 r5)는 2026-12-07 ADR 0013으로 없앰:
  // 온보딩은 저축·투자도 템플릿도 만들지 않아 마지막 화면(O-55) 뒤에 이어 갈 단계가 없다
  // 앱 잠금 권장(A-06, 2026-11-13): 온보딩·합류를 마친 계정만 로그인 직후 한 번. 마치기 전이면 온보딩 마지막 화면(O-55)·P-11 뒤에 물음
  if (session.bridge && s.onboarding_done) {
    const lock = await session.bridge.lock.status();
    if (!lock.hasPin && !prefs.pinAsked()) return { to: paths.pinSetup };
  }
  const back = prefs.returnTo() ?? (s.onboarding_done ? null : pendingInvitePath());
  prefs.setReturnTo(null);
  if (back) return { to: back };
  // 앱은 둘이어야 시작한다(ADR 0013 결정 1): 온보딩을 마쳤는데 아직 합류 전이면 홈이 아니라 합류 대기(O-70).
  // 2026-12-08 사용자 제보 ‘홈이 살짝 보였다가 넘어감’ — 여기서 정하지 않으면 홈을 그렸다가 게이트가 되돌린다
  if (s.onboarding_done && s.couple_state === 'not_joined') return { to: paths.waiting };
  return { to: paths.home };
}

/** 로그인 전에 누른 초대(P-01 ‘합류하기’)가 남아 있으면 그 P-01로 돌아가 바로 합류(?go=1). 없으면 null */
export function pendingInvitePath(): string | null {
  const code = prefs.pendingInvite();
  return code ? `/i/${code}?go=1` : null;
}

/** 이 기기에 앞 계정이 정한 PIN이 있으면 지움(다른 계정으로 로그인, 2026-11-10). 새 계정은 로그인 뒤 PIN을 새로 정함 */
async function forgetOtherAccountPin() {
  const uid = await session.userId().catch(() => null);
  if (!uid) return;
  const prev = prefs.lastUser();
  if (prev && prev !== uid) {
    await session.bridge?.lock.reset?.().catch(() => undefined);
    prefs.setPinAsked(false);
    // 앞 계정이 하던 화면(만료 뒤 돌아갈 곳)은 버림. 초대 링크(P-01)로 돌아가는 길은 계정과 상관없어 남김
    if (!prefs.returnTo()?.startsWith('/i/')) prefs.setReturnTo(null);
  }
  prefs.setLastUser(uid);
}

/**
 * 온보딩·합류를 마친 뒤 갈 곳(15 A-06 v2.2, 2026-11-13 ADR 0009 결정 12): 모바일 앱이고 이 기기에 PIN이 없고 아직 안 물었으면
 * A-06 “앱 잠금을 켤까요?”(건너뛸 수 있음), 아니면 then(기본 홈)
 */
export async function afterSetupPath(then: string = paths.home): Promise<string> {
  const b = session.bridge;
  if (!b || prefs.pinAsked()) return then;
  const lock = await b.lock.status().catch(() => null);
  if (!lock || lock.hasPin) return then;
  if (then !== paths.home) prefs.setReturnTo(then);
  return paths.pinSetup;
}
