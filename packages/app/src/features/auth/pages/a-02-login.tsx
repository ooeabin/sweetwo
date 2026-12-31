import { webAuth } from '@sweetwo/api';
import { authProviders, type AuthProvider } from '@sweetwo/core';
import { AuthLayout, Avatar, Illustration, ProviderButton, TOAST_MS } from '@sweetwo/ui';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { copy } from '../copy';
import { paths, type LoginEntryState, type LoginNotice } from '../flow';
import { prefs } from '../prefs';
import { useOnline } from '../../../shared/online';
import { session } from '../session';

type Entry = 'first_run' | 'revisit' | 'invite' | 'session_expired';

// A-02 로그인 방법 선택(로그인과 가입 한 화면)
export function A02Login() {
  const nav = useNavigate();
  const loc = useLocation();
  const st = (loc.state ?? {}) as LoginNotice & LoginEntryState;
  const online = useOnline();
  const recent = prefs.lastProvider();
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [notice, setNotice] = useState(st.toast ? undefined : st.notice);
  // 취소·실패 같은 결과는 버튼 위 알약으로 4초만(디자인 Toast)
  const [flash, setFlash] = useState(st.toast ? st.notice : undefined);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(undefined), TOAST_MS.plain);
    return () => clearTimeout(t);
  }, [flash]);
  const entry: Entry = st.entry ?? (recent ? 'revisit' : 'first_run');

  const start = async (p: AuthProvider) => {
    setBusy(p);
    setNotice(undefined);
    setFlash(undefined);
    if (session.bridge) {
      track('login_started', { method: p, entry, flow: 'browser' });
      const r = await session.bridge.auth.start(p);
      if (!r.ok) track('login_failed', { method: p, reason: 'browser_open_failed' });
      // A-03이 실패·취소 때 이 화면 상태(초대 문구, 뒤로, 진입)를 그대로 돌려줌(2026-11-10 S1-10)
      const back: LoginEntryState = {
        fromStart: st.fromStart,
        entry: st.entry,
        inviter: st.inviter,
      };
      nav(paths.wait, { state: { provider: p, failed: !r.ok, back } });
      return;
    }
    // 웹: 지금은 리다이렉트만(넓은 창 팝업은 아직)
    track('login_started', { method: p, entry, flow: 'redirect' });
    prefs.setPendingProvider(p);
    try {
      await webAuth.start(p, `${window.location.origin}${paths.callback}`);
    } catch {
      setBusy(null);
      setNotice(copy.providerError(p));
      track('login_failed', { method: p, reason: 'provider_error' });
    }
  };

  return (
    <AuthLayout
      // 2026-12-11 사용자 결정 ‘긴 제목은 두 줄로’: 초대로 들어온 A-02 제목은 다시 22/700(상태·로그인
      // 화면 기준)이고, 길면 문구에 넣은 줄바꿈으로 두 줄로 쓴다(전날 17/24로 줄였던 것을 되돌림)
      className={st.inviter ? 'hg-auth--login' : 'hg-auth--hero hg-auth--login'}
      media={
        st.inviter ? (
          // 초대한 사람 아바타(사진 없음: 닉네임 글자, 시작한 사람 = person-1). 글자는 제목이 읽어 주니 화면 읽기에서 숨김
          <Avatar name={st.inviter} no={1} size="xl" />
        ) : (
          // 2026-11-30 사용자 결정: 워드마크 대신 커플 고양이 그림(O-01은 워드마크 그대로, 캐치프레이즈 높이는 같음). 뜻은 아래 캐치프레이즈가 전해 장식(alt 없음)
          <Illustration name="hero-couple" className="hg-auth__heroart" />
        )
      }
      // 2026-12-30 사용자 확정 시안: 초대 없이 들어오면 캐치프레이즈 대신 할 일 제목 + 도움말 한 줄(O-01에만 캐치프레이즈)
      title={st.inviter ? copy.joinTitle(st.inviter) : copy.loginTitle}
      help={st.inviter ? undefined : copy.loginHelp}
      onBack={st.fromStart ? () => nav(-1) : undefined}
      backLabel={st.inviter ? undefined : copy.toStart}
      actions={
        <>
          {authProviders.map((p) => (
            <ProviderButton
              key={p}
              provider={p}
              recent={recent === p}
              recentLabel={copy.recent}
              disabled={!online || busy !== null}
              className={busy === p ? 'is-loading' : undefined}
              bubble={st.conflict === p ? copy.emailConflict(p) : undefined}
              onClick={() => void start(p)}
            >
              {copy.continueWith[p]}
            </ProviderButton>
          ))}
        </>
      }
      alert={!online ? copy.offline : st.conflict ? undefined : notice}
      toast={online && flash ? { message: flash, onDismiss: () => setFlash(undefined) } : undefined}
    />
  );
}
