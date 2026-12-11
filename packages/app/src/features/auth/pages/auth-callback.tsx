import { webAuth } from '@sweetwo/api';
import { AuthLayout } from '@sweetwo/ui';
import { useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { BootBars } from '../../../shared/boot-bars';
import { copy } from '../copy';
import { nextScreen } from '../../frame';
import { paths, routeAfterLogin } from '../flow';
import { prefs } from '../prefs';

// /auth/callback: 소셜 로그인에서 돌아오는 웹 페이지(https://app.sweetwo.kr/auth/callback)
// - from=app(모바일 로그인 창): code(또는 error)와 state를 sweetwo:// 딥링크로 넘긴다(A-03 5번 ‘복귀 페이지’).
//   모바일은 로그인 창이 sweetwo://를 받자마자 닫혀 이 화면이 거의 보이지 않음
// - 웹: code를 세션으로 바꾸고 다음 화면으로
function readParams() {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const pick = (k: string) => q.get(k) ?? h.get(k);
  return { from: pick('from'), state: pick('state'), code: pick('code'), error: pick('error') };
}

export function AuthCallback() {
  const nav = useNavigate();
  const p = useMemo(readParams, []);
  const done = useRef(false);

  const deepLink = useMemo(() => {
    if (p.from !== 'app' || !p.state) return null;
    const u = new URL('sweetwo://auth/callback');
    u.searchParams.set('state', p.state);
    if (p.error) u.searchParams.set('error', p.error);
    else if (p.code) u.searchParams.set('code', p.code);
    return u.toString();
  }, [p]);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (deepLink) {
      window.location.href = deepLink;
      return;
    }
    const provider = prefs.pendingProvider();
    prefs.setPendingProvider(null);
    if (!provider) {
      nav(paths.login, { replace: true, state: { notice: copy.relogin } });
      return;
    }
    if (p.error || !p.code) {
      const cancelled = p.error === 'access_denied';
      track('login_failed', {
        method: provider,
        reason: cancelled ? 'cancelled' : 'provider_error',
      });
      nav(paths.login, {
        replace: true,
        state: { notice: cancelled ? copy.cancelled : copy.providerError(provider), toast: true },
      });
      return;
    }
    void webAuth
      .exchange(p.code)
      .then(() => routeAfterLogin(provider))
      // 2026-12-11 사용자 제보 “화면 전환이 너무 빨라서 어색해 보이는 구간도 있음”: 소셜 로그인을
      // 마치고 들어오는 이 이동은 사람이 ‘로그인’을 눌러 넘어온 흐름인데 REPLACE라 움직임 없이 툭 바뀌었다.
      // 흐름이 방향을 주는 이동(nextScreen)으로 바꿔 다른 화면과 같은 전환으로 들어온다
      .then((r) => nav(r.to, nextScreen(r.state as Record<string, unknown> | undefined)))
      .catch(() => {
        track('login_failed', { method: provider, reason: 'request_mismatch' });
        nav(paths.login, { replace: true, state: { notice: copy.relogin } });
      });
  }, [deepLink, nav, p]);

  // 2026-12-10 사용자 제보 “로그인 클릭 → 약관 동의로 넘어갈 때 빈 화면이 보임”: 세션을 만들고 갈 곳을
  // 정하는 동안 아무것도 그리지 않고 있었다. 다음이 질문 화면(A-04·A-05)이라 그 모양 뼈대로 기다린다
  // (13 공통 상태 5번, 2026-11-25 구역 7. 0.3초 안에 끝나면 아무것도 안 보여 깜빡이지 않는다).
  // 기다리는 그림(찻잔 `status-wait`)은 A-03 ‘브라우저에서 로그인 중이에요’ 그림이라 여기서는 쓰지 않는다
  // (2026-12-10 사용자 제보 “찻잔..?”)
  // 다음이 A-05 약관 동의라 그 모양에 맞춘다: 머리 ‹ + 제목 + ‘모두 동의해요’ 판과 동의 줄들 + 아래 주 버튼
  // 첫 자리(.hg-boot)와 **같은 바를 그대로** 둔다(2026-12-11 사용자 제보 “카카오로 로그인 눌렀는데
  // 스켈레톤 깜빡임 생김”): 이미 로그인 정보가 있어 금방 돌아오는 길에서는 바 → 질문 뼈대 → 약관으로
  // 뼈대가 두 번 바뀌어 깜빡였다. 이제 바 → 약관, 한 번만 바뀐다
  if (!deepLink) return <BootBars />;
  return (
    <AuthLayout
      title={copy.doneTitle}
      help={copy.doneHelp}
      actions={
        <a className="hg-btn hg-btn--primary hg-btn--block" href={deepLink}>
          {copy.openApp}
        </a>
      }
    />
  );
}
