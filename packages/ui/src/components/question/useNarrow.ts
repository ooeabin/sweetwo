import { useEffect, useState } from 'react';

/** 미디어 쿼리를 구독한다(서버·테스트에서 window가 없으면 false) */
function useMedia(q: string) {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const sync = () => setOn(m.matches);
    sync();
    m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, [q]);
  return on;
}

/** 좁은 창(768px 미만). 레이아웃(단 수, 머리 모양)을 가르는 기준 */
export function useNarrow() {
  return useMedia('(max-width: 767px)');
}

/**
 * 터치로 쓰는 기기(2026-12-01 사용자 결정). 앱 숫자 키패드처럼 **입력 방식**이 가르는 것에 쓴다.
 *
 * 예전에는 키패드도 `useNarrow`(창 너비 768)로 갈랐는데 기준이 어긋나 있었다:
 * 태블릿(iPad, Galaxy Tab)은 터치인데 768 이상이라 OS 키보드가 떴고, 데스크톱에서 창만 줄이면
 * 물리 키보드가 있는데도 앱 키패드가 떴다. 앱 키패드의 쓸모는 ‘터치로 숫자만 빠르게’라
 * 너비가 아니라 가리키는 방식으로 가른다(`CLAUDE.md`의 ‘마우스·트랙패드가 있는 화면만’과 같은 결).
 */
export function useTouch() {
  return useMedia('(pointer: coarse)');
}
