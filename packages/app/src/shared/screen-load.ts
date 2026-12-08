import type { QueryClient } from '@tanstack/react-query';

/** 화면이 처음 그려질 때 기다리는 것들(기능 폴더 data.ts에 화면 옆에 둔다) */
export type ScreenData = (qc: QueryClient) => Promise<unknown>[];

/**
 * 더 기다리지 않고 넘어가는 한계(2026-12-08 사용자 결정 ‘화면을 지우지 않는 로딩’).
 * 느린 망에서 아무 일도 안 일어나는 것처럼 보이지 않게, 이만큼 넘으면 평소대로 뼈대를 보여 준다.
 */
const CAP = 700;

/**
 * 화면을 지우지 않는 로딩(13 공통 상태 5번): 라우터가 다음 화면 데이터를 먼저 받아 두면
 * 그동안 **보던 화면이 그대로 남고** 맨 위 얇은 막대만 보인다(TopLoading). 받아 둔 게 있으면
 * (두 번째부터) 바로 지나간다.
 *
 * 못 받아도 화면으로 넘어간다(allSettled): 오류 카드와 ‘다시 시도’는 화면 틀이 보여 준다(13 공통 상태 7번).
 */
export const screenLoader =
  (qc: QueryClient, data: ScreenData, started: () => boolean) => async () => {
    // 앱을 켜며 처음 그리는 화면은 기다리지 않는다: 지울 화면이 없어 빈 흰 화면이 되고,
    // 그때는 화면 문(OnboardingGate)이 주소로 아는 화면 모양 뼈대를 보여 준다(13 공통 상태 5번)
    if (!started()) return null;
    await Promise.race([
      Promise.allSettled(data(qc)),
      new Promise((done) => setTimeout(done, CAP)),
    ]);
    return null;
  };
