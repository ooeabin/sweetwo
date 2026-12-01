import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * 머리 ‹: 온 곳으로 돌아감(앱 안에서 온 기록이 있으면 back), 바로 열렸으면 fallback(기본 위 화면, 2026-11-16 IA PR-1).
 *
 * 앱 안에서 왔는지는 `location.key`로 본다(2026-12-01): 그 화면이 이 실행의 첫 기록이면 키가 `'default'`.
 * 예전 `window.history.length > 1`은 알림 딥링크·위젯·새로고침처럼 리다이렉트를 거쳐 들어오면
 * 첫 화면인데도 참이 되어 ‹가 앱 밖(또는 엉뚱한 화면)으로 나갔다. N-04가 쓰던 판정과 같은 것 하나로 모음.
 */
export function useBackOr(fallback: string) {
  const nav = useNavigate();
  const { key } = useLocation();
  return useCallback(
    () => (key !== 'default' ? nav(-1) : nav(fallback)),
    [nav, key, fallback],
  );
}
