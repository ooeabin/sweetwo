import { useLayoutEffect, type RefObject } from 'react';

/**
 * 화면 아래 고정 바 높이를 `--hg-bottom-bar-h`로 알린다(Toast가 그 위로 뜨게, Toast.md ‘아래 고정 바’).
 * StickyBar·QuestionLayout·AuthLayout이 모두 이것 하나를 쓴다(예전에는 셋이 각자 설정·제거했다).
 *
 * **화면이 바뀔 때 값이 잠깐 비지 않는다**(2026-12-11 사용자 제보 “토스트가 없어졌다가 다시 뜸”):
 * 재어 보니 떠나는 화면의 바가 값을 지운 프레임에 토스트가 64px 아래로 내려갔다가 다음 화면의 바가
 * 값을 넣으며 되돌아왔다. 그래서 지우는 일은 **다음 프레임으로 미루고**, 그 사이에 새 바가 들어오면
 * 지우지 않는다. 바가 여럿이면 가장 마지막에 들어온 것(지금 화면)을 쓴다.
 */
type Bar = { el: HTMLElement; measure: (el: HTMLElement) => number | null };
const bars: Bar[] = [];
let frame = 0;

function apply() {
  const root = document.documentElement;
  for (let i = bars.length - 1; i >= 0; i--) {
    const bar = bars[i];
    const h = bar ? bar.measure(bar.el) : null;
    if (h != null) {
      root.style.setProperty('--hg-bottom-bar-h', `${Math.round(h)}px`);
      return;
    }
  }
  root.style.removeProperty('--hg-bottom-bar-h');
}

/** 다음 프레임에 다시 본다(그때까지 새 바가 들어오면 값이 안 빈다) */
function applyLater() {
  if (typeof requestAnimationFrame === 'undefined') return apply();
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(apply);
}

/**
 * @param measure 지금 높이(px). 알릴 필요가 없으면 null(예: 태블릿 가운데 묶음처럼 화면 아래에 붙지 않을 때)
 * @param on 이 화면에 아래 고정 바가 있을 때만
 */
export function useBottomBarHeight(
  ref: RefObject<HTMLElement | null>,
  measure: (el: HTMLElement) => number | null,
  on: boolean,
  deps: readonly unknown[] = [],
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const bar: Bar = { el, measure };
    bars.push(bar);
    apply();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    ro?.observe(el);
    window.addEventListener('resize', apply);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', apply);
      const i = bars.indexOf(bar);
      if (i >= 0) bars.splice(i, 1);
      applyLater();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...deps]);
}
