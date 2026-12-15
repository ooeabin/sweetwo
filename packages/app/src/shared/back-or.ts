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
  // 되돌아갈 기록이 없어 주소로 보낼 때도 ‘뒤로’ 움직임으로 들어오게 방향을 준다
  // (2026-12-15 사용자 제보 “‹ 애니메이션이 모든 화면에서 동일하지 않음”, frame `backScreen`과 같은 값.
  //  shared는 features를 부르지 않으므로 값만 여기 적는다)
  return useCallback(
    () => (canGoBack(key) ? nav(-1) : nav(fallback, { state: { enter: 'back' } })),
    [nav, key, fallback],
  );
}

/** 지금 기록 자리(react-router가 history.state.idx에 넣어 둔다). 모르면 null */
const histIdx = (): number | null => {
  const st: unknown = typeof window === 'undefined' ? null : window.history.state;
  return st && typeof st === 'object' && 'idx' in st && typeof st.idx === 'number' ? st.idx : null;
};

/**
 * 뒤로 갈 기록이 있나(2026-12-09 ‹ 점검):
 * `key`만 보면 **리다이렉트를 거쳐 들어온 첫 화면**이 걸린다(`<Navigate replace>`가 키를 새로 만든다).
 * 그러면 ‹가 앱 밖으로 나가(브라우저는 빈 화면, 웹뷰는 앱이 닫힘) 버려서, 기록 자리(idx)가 0인지도 같이 본다.
 */
const canGoBack = (key: string) => key !== 'default' && (histIdx() ?? 0) > 0;
