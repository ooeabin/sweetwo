/**
 * 짧은 사이에 몰려 오는 호출을 하나로 모은다(뒤쪽 한 번만, 기본 250ms).
 * Realtime은 행마다 신호를 보내서(월급 계획 저장 한 번 = 줄 수만큼 split_line·pay_check_line 변경) 신호마다 다시 읽으면
 * 같은 조회가 수십 번 겹친다(2026-12-31 데브 서버 점검: 템플릿 저장 한 번에 요청 85건, start_checklist 25번).
 * 한 묶음이 끝난 뒤 한 번만 다시 읽으면 화면은 같고 요청은 하나다.
 */
export function coalesce(fn: () => void, ms = 250): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  return () => {
    if (t) clearTimeout(t);
    t = setTimeout(() => {
      t = null;
      fn();
    }, ms);
  };
}
