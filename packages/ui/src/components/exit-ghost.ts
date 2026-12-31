import { useLayoutEffect, type RefObject } from 'react';

/**
 * 닫힘 애니메이션(2026-12-31 사용자 승인 ‘애니메이션 시안’ 1번, DESIGN ‘움직임’):
 * 시트·확인창·서랍·토스트는 부모가 `open`을 끄는 순간 React가 바로 떼어 내 닫힐 때 툭 사라졌다.
 * 떼어 내기 직전(layout effect 정리 단계, 아직 DOM에 붙어 있음)에 **같은 모양의 잔상을 복제해** `is-closing`으로
 * 나가는 움직임만 재생한 뒤 지운다. 그래서 어떤 길로 닫히든(✕, 바깥, Esc, 줄 선택, 화면 이동) 모두 같은 닫힘이고
 * 화면 코드는 손대지 않는다.
 * - 잔상은 **닫힌 Shadow DOM** 안에 둔다(`hg-ghost` 호스트, `inert` + `aria-hidden`): 포커스·화면 읽기·자동화(Playwright
 *   `getByText`·클래스 locator)·누르기 어디에도 잡히지 않는다. 글자가 있는 상자라 복제본이 문서에 그대로 있으면 같은 문구가 둘이 된다.
 *   문서의 스타일시트를 한 번 모아 둔 constructed sheet를 붙여 같은 모양으로 그린다(토큰은 html에서 상속)
 * - ‘동작 줄이기’, 또는 adoptedStyleSheets가 없는 환경이면 잔상 없이 바로 사라진다
 * - `wrapParent`: 토스트처럼 자리를 쥔 부모 상자(`hg-toasts`)가 함께 떼어질 때 부모 껍데기도 복제한다
 */
const GHOST_MS = 300;

/**
 * 문서의 스타일을 **원문 그대로** 모은다(`<style>`의 글자, `<link rel="stylesheet">`는 한 번 받아 둠).
 * cssRules → cssText로 다시 내보내면 Chrome이 `font: var(--x); font-weight: var(--y)` 같은 var() 든 축약을 깨뜨려
 * `font`가 통째로 빠진다(2026-12-31 사용자 제보 “시트가 내려갈 때 글자가 커져”: 15px 줄이 17px로). 원문은 그대로 파싱된다.
 * `@font-face`는 뺀다: 섀도 안에 글꼴 규칙이 또 있으면 그 글꼴을 다시 불러오는 사이 대체 글꼴로 그려진다. 문서가 불러 둔 글꼴을 그대로 쓴다
 */
let cached: { sheet: CSSStyleSheet; key: string } | null = null;
let building: string | null = null;
const linkText = new Map<string, string>();
const stripFonts = (css: string) => css.replace(/@font-face\s*\{[^}]*\}/g, '');

function sources(): { key: string; styles: string[]; links: string[] } {
  const styles: string[] = [];
  const links: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')) {
    if (el instanceof HTMLLinkElement) {
      if (el.href) links.push(el.href);
    } else styles.push(el.textContent ?? '');
  }
  return { key: `${styles.length}:${styles.reduce((n, t) => n + t.length, 0)}:${links.join('|')}`, styles, links };
}

/** 미리 모아 둔다(시트가 열릴 때 부름). <link>는 받아 와야 해서 비동기 */
function prepareGhostStyles() {
  if (typeof document === 'undefined' || typeof CSSStyleSheet !== 'function') return;
  if (!('adoptedStyleSheets' in Document.prototype)) return;
  const src = sources();
  if ((cached && cached.key === src.key) || building === src.key) return;
  building = src.key;
  const missing = src.links.filter((h) => !linkText.has(h));
  void Promise.all(
    missing.map((h) =>
      fetch(h)
        .then((r) => r.text())
        .then((t) => linkText.set(h, t))
        .catch(() => linkText.set(h, '')),
    ),
  ).then(() => {
    if (building !== src.key) return;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(
        stripFonts([...src.links.map((h) => linkText.get(h) ?? ''), ...src.styles].join('\n')),
      );
      cached = { sheet, key: src.key };
    } catch {
      /* 못 만들면 잔상 없이 닫힘 */
    }
    building = null;
  });
}

function ghostStyles(): CSSStyleSheet | null {
  if (!cached) return null;
  const src = sources();
  if (cached.key !== src.key) prepareGhostStyles();
  return cached.sheet;
}

// 잔상 안 요소는 무엇도 누를 수 없게(`hg-toasts > *`처럼 pointer-events를 켜 둔 규칙까지 덮음)
let noPointerSheet: CSSStyleSheet | null = null;
function noPointer(): CSSStyleSheet {
  if (!noPointerSheet) {
    noPointerSheet = new CSSStyleSheet();
    noPointerSheet.replaceSync(':host, :host * { pointer-events: none !important; }');
  }
  return noPointerSheet;
}

export function useExitGhost(ref: RefObject<HTMLElement | null>, wrapParent = false) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    prepareGhostStyles();
    return () => {
      if (typeof document === 'undefined' || !el.isConnected) return;
      if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
      const sheet = ghostStyles();
      if (!sheet) return;
      // 아직 붙어 있는 지금 복제해 두고, 정말 떼어졌는지는 한 틱 뒤에 본다:
      // 개발 모드 StrictMode는 붙이자마자 정리를 한 번 더 부르는데 그때 잔상을 만들면 시트가 뜨는 순간 둘이 겹쳐 보인다
      const ghost = el.cloneNode(true) as HTMLElement;
      const parent = el.parentElement;
      queueMicrotask(() => {
        if (el.isConnected) return;
        ghost.classList.add('is-closing');
        for (const n of ghost.querySelectorAll('[id]')) n.removeAttribute('id');
        let inner = ghost;
        if (wrapParent && parent) {
          inner = parent.cloneNode(false) as HTMLElement;
          inner.removeAttribute('id');
          inner.appendChild(ghost);
        }
        const host = document.createElement('div');
        host.className = 'hg-ghost';
        host.setAttribute('aria-hidden', 'true');
        host.inert = true;
        const root = host.attachShadow({ mode: 'closed' });
        root.adoptedStyleSheets = [sheet, noPointer()];
        root.appendChild(inner);
        document.body.appendChild(host);
        setTimeout(() => host.remove(), GHOST_MS);
      });
    };
  }, [ref, wrapParent]);
}
