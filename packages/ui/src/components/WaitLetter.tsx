import { Illustration } from './Illustration';

/**
 * 기다리는 편지봉투(O-70 합류 대기, 2026-12-09 사용자 결정 “점을 빼고 봉투로 기다림을 표현하자”,
 * 같은 날 “봉투 가운데에도 하트 스티커를” — 봉투를 봉한 하트 스티커(포인트 색) 하나,
 * 같은 날 “편지지는 우리 앱 그림체 스타일로”): 다른 상태 화면과 같은 96px 크레용 그림
 * (`status-invite-sent`, 크림색 봉투 + 살구색 입구)이 아주 천천히 떠오르며 기다리는 중임을 알린다.
 * 뜻은 늘 글자로도 전하므로(제목 “파트너를 기다리고 있어요”) 장식 그림(`alt=""`)이다.
 * ‘동작 줄이기’면 움직이지 않고 봉투가 그대로 보인다(bundle.css).
 */
export function WaitLetter({ className }: { className?: string }) {
  return (
    <span className={`hg-auth__art hg-waitletter${className ? ` ${className}` : ''}`}>
      <Illustration name="status-invite-sent" className="hg-waitletter__art" />
      <Illustration name="sticker-heart" className="hg-waitletter__seal" />
    </span>
  );
}
