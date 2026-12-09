/**
 * 기다리는 편지봉투(O-70 합류 대기, 2026-12-09 사용자 결정 “점을 빼고 봉투로 기다림을 표현하자”):
 * 보낸 초대가 상대에게 가 있다는 뜻을 봉투 하나로 전하고, 아주 천천히 떠오르며 기다리는 중임을 알린다.
 * 크레용 그림과 같은 결(테두리 없는 면 색, 살짝 찌그러진 모서리, 한쪽이 옅은 아주 약한 명암)로 그린다.
 * 뜻은 늘 글자로도 전하므로(제목 “파트너를 기다리고 있어요”) 화면 읽기에서는 숨긴다.
 * ‘동작 줄이기’면 움직이지 않고 봉투가 그대로 보인다(bundle.css).
 */
export function WaitLetter({ className }: { className?: string }) {
  return (
    <div className={className ? `hg-waitletter ${className}` : 'hg-waitletter'} aria-hidden="true">
      <span className="hg-waitletter__body" />
      <span className="hg-waitletter__flap" />
    </div>
  );
}
