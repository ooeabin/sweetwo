import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** 흐름 기록 수(이 단계까지 쌓인 화면 수)를 넘기는 `location.state` 모양 */
type FlowState = { flowSteps?: number } | null;

/**
 * 다음 단계로 밀 때 넘기는 state(2026-12-08 사용자 결정 “뒤로 가기가 이상한 화면으로 간다”):
 * 지금까지 쌓인 화면 수 + 1. 마지막 단계가 이만큼 되돌아가면 **흐름에 들어오기 전 화면**이 나온다.
 */
export const flowStep = (state: unknown, add = 1) => ({
  ...(state as object | null),
  flowSteps: ((state as FlowState)?.flowSteps ?? 1) + add,
});

/**
 * 흐름(고치기·추가처럼 저장하면 끝나는 화면)을 **마치고 돌아갈 때**(2026-12-08 사용자 결정, DEV_GUIDE ‘뒤로 가기’).
 *
 * 돌아갈 화면으로 `replace`하면 흐름 화면만 바뀌고 **들어올 때 쌓인 기록은 그대로** 남아,
 * 끝낸 뒤 뒤로를 누르면 중간 단계로 되돌아가거나(두 단계 흐름) 같은 화면이 한 번 더 나온다(한 단계 흐름).
 * 그래서 되돌아가서(`nav(-n)`) 흐름을 기록에서 지운다 — 뒤로는 늘 흐름에 들어오기 전 화면으로 간다.
 *
 * 앱 밖에서 바로 열렸으면(딥링크·새로고침) 되돌아갈 기록이 없으니 `fallback`으로 바꿔치기한다(`useBackOr`와 같은 판정).
 */
export function useFlowExit(fallback: string) {
  const nav = useNavigate();
  const { key, state } = useLocation();
  const steps = (state as FlowState)?.flowSteps ?? 1;
  return useCallback(() => {
    if (key !== 'default') nav(-steps);
    else nav(fallback, { replace: true });
  }, [nav, key, steps, fallback]);
}
