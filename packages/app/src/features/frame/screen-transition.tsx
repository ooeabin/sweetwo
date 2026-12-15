import { useState, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** 주소를 바꿔치는 이동(REPLACE)이라도 사람이 넘긴 흐름이면 방향을 직접 준다(nav(to, { state: { enter: 'fwd' } })) */
export type ScreenEnter = 'fwd' | 'back';

/**
 * 흐름의 다음 화면으로 보낼 때 쓰는 이동 옵션(2026-12-10 사용자 결정 ‘전환 공통 정리’):
 * 뒤로 돌아갈 수 없어 주소를 바꿔치지만(replace) 사람이 눌러 넘어간 것이라 앞으로 밀려 들어온다.
 * 가입 → 온보딩, 온보딩 마지막 → A-06·O-70, A-06 → 다음, 합류 마지막 → P-09계가 이걸 쓴다.
 * 안내를 같이 넘길 때는 `nextScreen({ notice })`처럼 상태를 합친다
 */
export const nextScreen = (state?: Record<string, unknown>) => ({
  replace: true as const,
  state: { ...state, enter: 'fwd' as const },
});

/**
 * 흐름의 **앞 화면으로 되돌릴 때** 쓰는 이동 옵션(2026-12-15 사용자 제보 “‹ 눌렀을 때 애니메이션이 모든
 * 화면에서 동일하지 않은 것 같아”): ‹인데 기록이 없어 주소로 보내거나(`useBackOr` 되돌아갈 곳) 주소를
 * 바꿔치는 화면은 라우터가 PUSH·REPLACE로 알려 줘 ‘앞으로 밀려 들어오는’ 모양이 됐다.
 * 이 옵션을 주면 어떤 길로 가든 ‹는 늘 같은 ‘뒤로’ 움직임으로 들어온다
 */
export const backScreen = (replace = false, state?: Record<string, unknown>) => ({
  ...(replace ? { replace: true as const } : {}),
  state: { ...state, enter: 'back' as const },
});

/**
 * 화면 전환(2026-12-08 사용자 결정 ‘‹ 화면만, CSS로만’, DESIGN ‘움직임’):
 * ‹가 있는 화면(홈 밖)이 들어올 때만 옆에서 가볍게 밀려 들어온다. 움직임은 CSS가 다 하고(`hg-screen--*`)
 * 여기서는 방향만 정한다. 나가는 화면은 라우터가 곧바로 지우니 들어오는 쪽만 움직인다.
 *
 * - **홈은 움직이지 않는다**: 허브(바탕)라 늘 제자리에 있는 것처럼 보이게.
 * - **처음 띄운 화면도 움직이지 않는다**: 깊은 링크로 열면 라우터가 `POP`으로 알려 줘
 *   가만히 두면 ‘뒤로 나가는’ 모양으로 들어온다.
 * - **주소만 바꿔치는 이동(`REPLACE`)도 움직이지 않는다**: 문(OnboardingGate)이 보내는 곳,
 *   옛 주소 넘김, `/salary/plan/current` → 그 템플릿처럼 사람이 화면을 넘긴 게 아닌 이동이다.
 *   단 **`state.enter`를 준 REPLACE는 움직인다**(2026-12-10 사용자 제보 “가입 → 온보딩이 순식간에 전환돼
 *   매끄럽지 못함”): 가입을 마치고 온보딩 첫 화면으로 가는 것처럼, 뒤로 돌아갈 수 없어 REPLACE로 보내지만
 *   사람이 ‘다음’을 눌러 넘어간 흐름이다.
 * - 이 칸은 화면이 바뀌어도 그대로 있어야 한다(앱 틀 **밖**에 두는 까닭):
 *   불러오는 중 뼈대(LoadingFrame)와 내용은 서로 다른 틀이라 앱 틀에 움직임을 걸면
 *   내용이 올 때 애니메이션이 끊긴다. 칸이 남아 있으면 뼈대 → 내용으로 바뀌어도 한 번 쭉 들어온다.
 * - 같은 방향으로 잇따라 들어오면 클래스가 그대로여서 애니메이션이 다시 시작되지 않는다.
 *   그래서 이름을 두 벌(`fwd`·`fwd-b`) 번갈아 쓴다.
 */
export function ScreenTransition({ children }: { children: ReactNode }) {
  const { pathname, state } = useLocation();
  const type = useNavigationType();
  const enter = (state as { enter?: ScreenEnter } | null)?.enter;
  // 처음 띄울 때는 움직이지 않는다. 단 흐름이 방향을 준 이동(state.enter)은 이 칸이 그 화면과 함께
  // 새로 생기므로(온보딩처럼 바깥에 남아 있지 않은 칸) 첫 그림부터 움직인다
  const [at, setAt] = useState<{ path: string; cls: string | null }>(() => ({
    path: pathname,
    cls: enter ?? null,
  }));
  if (at.path !== pathname) {
    // 흐름이 직접 준 방향(state.enter)이 먼저다(2026-12-15): ‹가 주소로 보내는 길(PUSH·REPLACE)도
    // POP과 같은 ‘뒤로’ 움직임이 되게 한다. 주지 않았으면 라우터가 알려 준 종류로
    const dir = enter ?? (type === 'POP' ? 'back' : type === 'PUSH' ? 'fwd' : null);
    setAt({ path: pathname, cls: dir && `${dir}${at.cls?.endsWith('-b') ? '' : '-b'}` });
  }
  const cls = pathname === '/' || at.path !== pathname ? null : at.cls;
  return (
    <div className="hg-screens">
      <div className={cls ? `hg-screen hg-screen--${cls}` : 'hg-screen'}>{children}</div>
    </div>
  );
}
