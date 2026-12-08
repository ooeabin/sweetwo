import { useState, type ReactNode } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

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
 * - 이 칸은 화면이 바뀌어도 그대로 있어야 한다(앱 틀 **밖**에 두는 까닭):
 *   불러오는 중 뼈대(LoadingFrame)와 내용은 서로 다른 틀이라 앱 틀에 움직임을 걸면
 *   내용이 올 때 애니메이션이 끊긴다. 칸이 남아 있으면 뼈대 → 내용으로 바뀌어도 한 번 쭉 들어온다.
 * - 같은 방향으로 잇따라 들어오면 클래스가 그대로여서 애니메이션이 다시 시작되지 않는다.
 *   그래서 이름을 두 벌(`fwd`·`fwd-b`) 번갈아 쓴다.
 */
export function ScreenTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const [at, setAt] = useState<{ path: string; cls: string | null }>({ path: pathname, cls: null });
  if (at.path !== pathname) {
    const dir = type === 'POP' ? 'back' : type === 'PUSH' ? 'fwd' : null;
    setAt({ path: pathname, cls: dir && `${dir}${at.cls?.endsWith('-b') ? '' : '-b'}` });
  }
  const cls = pathname === '/' || at.path !== pathname ? null : at.cls;
  return (
    <div className="hg-screens">
      <div className={cls ? `hg-screen hg-screen--${cls}` : 'hg-screen'}>{children}</div>
    </div>
  );
}
