import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { bindQueryOnline } from './shared/online';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { trackInputModality } from '@sweetwo/ui';
import { initSession } from './features/auth';
import { restoreCache, startCacheSaver } from './shared/offline-cache';
import { onSessionReset } from './shared/session-reset';
import type { Platform } from './platform';
import { makeRoutes } from './routes';
import { trackWidgetTap } from './features/home';
import { qk } from '@sweetwo/api';
import { startAnalytics, type AnalyticsPerson } from './shared/analytics-ga';

// 다크 모드는 토큰이 처리한다([data-theme="dark"]). 여기서 시스템 설정을 따라 붙이기만 한다(설정 S 탭의 화면 모드가 생기면 그 값 우선).
function useSystemTheme() {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => (document.documentElement.dataset.theme = mq.matches ? 'dark' : 'light');
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
}

export function App({ platform }: { platform: Platform }) {
  // 세션 방식(모바일 앱 브리지 / 웹 브라우저 저장소)을 Supabase를 처음 쓰기 전에 정한다
  const [queryClient] = useState(() => {
    initSession(platform);
    bindQueryOnline();
    return new QueryClient();
  });
  // 라우터가 첫 화면을 다 그린 뒤부터(state.initialized) 화면을 지우지 않는 로딩이 동작한다(shared/screen-load.ts)
  const [router] = useState(() => {
    let r: ReturnType<typeof createBrowserRouter> | null = null;
    r = createBrowserRouter(makeRoutes(queryClient, () => r?.state.initialized ?? false));
    return r;
  });
  // 로그아웃하면 앞 계정 화면 데이터를 메모리에서 모두 비움(features/auth sign-out.ts, 2026-11-10)
  useEffect(() => onSessionReset(() => queryClient.clear()), [queryClient]);
  useSystemTheme();
  // 누른 뒤 포커스 테두리 숨김(손가락·마우스), 키보드면 보임(@sweetwo/ui input-modality, 2026-11-11)
  useEffect(() => trackInputModality(), []);
  // 앱: 기기에 둔 마지막 데이터를 먼저 채우고(오프라인 조회) 그린 뒤, 받은 데이터를 계속 기기에 둠
  const [restored, setRestored] = useState(() => !window.sweetwo?.cache);
  useEffect(() => {
    const bridge = window.sweetwo;
    if (!bridge?.cache) return;
    let stop: () => void = () => undefined;
    void restoreCache(queryClient, bridge).finally(() => {
      setRestored(true);
      stop = startCacheSaver(queryClient, bridge);
    });
    return () => stop();
  }, [queryClient]);
  // 새 화면으로 가면 맨 위부터(2026-11-03, W-02 아래쪽에서 ‘월급 계획 고치기’를 누르면 W-01이 내려간 채 열리던 것). 뒤로 가기는 브라우저 기억대로
  useEffect(() => {
    let last = router.state.location.pathname;
    return router.subscribe((st) => {
      if (st.location.pathname !== last && st.historyAction !== 'POP') window.scrollTo(0, 0);
      last = st.location.pathname;
    });
  }, [router]);
  // 분석(ADR 0010): 모바일 브리지가 있으면 GA4로(이벤트, 화면 ID screen_view, 가명 사용자). 없으면(브라우저) 개발 중 콘솔만
  useEffect(() => {
    const a = window.sweetwo?.analytics;
    if (!a) return;
    const cache = queryClient.getQueryCache();
    const person = (): AnalyticsPerson | null => {
      const me = queryClient.getQueryData<AnalyticsPerson | null>(qk.me);
      return me ? { id: me.id, space_id: me.space_id, analytics_off: me.analytics_off } : null;
    };
    return startAnalytics(a, router, (cb) => {
      cb(person());
      return cache.subscribe((ev) => {
        if (ev.query.queryKey.length === 1 && ev.query.queryKey[0] === qk.me[0]) cb(person());
      });
    });
  }, [queryClient, router]);
  // 앱 링크(sweetwo://open…)가 고른 화면으로
  // 위젯에서 왔으면 widget_tapped(32 4-7, 2026-11-13 PR 14)
  useEffect(
    () =>
      window.sweetwo?.onNavigate((path, from) => {
        if (from) trackWidgetTap(path, from);
        void router.navigate(path);
      }),
    [router],
  );
  if (!restored) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <div className="hg-root" data-platform={platform}>
        <RouterProvider router={router} />
      </div>
    </QueryClientProvider>
  );
}
