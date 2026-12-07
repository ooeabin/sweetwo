/**
 * 기다리는 점 셋(O-70 합류 대기, 2026-12-07 사용자 결정): 크레용 그림과 같은 결로 그린 “…”이
 * 점 하나씩 떠오르며 기다리는 중임을 알린다. 뜻은 늘 글자로도 전하므로(제목 “파트너를 기다리고 있어요”)
 * 화면 읽기에서는 숨긴다. ‘동작 줄이기’면 움직이지 않고 세 점이 그대로 보인다(bundle.css).
 */
export function WaitDots({ className }: { className?: string }) {
  return (
    <div className={className ? `hg-waitdots ${className}` : 'hg-waitdots'} aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  );
}
