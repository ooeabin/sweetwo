import { Illustration } from './Illustration';

/**
 * 기다리는 편지봉투(O-70 합류 대기, 2026-12-09 사용자 결정 “점을 빼고 봉투로 기다림을 표현하자”,
 * 같은 날 “편지지는 우리 앱 그림체 스타일로”): 다른 상태 화면과 같은 96px 크레용 그림
 * (`status-invite-sent`, 크림색 봉투 + 살구색 입구)이 아주 천천히 떠오르며 기다리는 중임을 알린다.
 * 뜻은 늘 글자로도 전하므로(제목 “파트너를 기다리고 있어요”) 장식 그림(`alt=""`)이다.
 * ‘동작 줄이기’면 움직이지 않고 봉투가 그대로 보인다(bundle.css).
 */
export function WaitLetter({ className }: { className?: string }) {
  // 2026-12-09에 봉투 가운데에 하트 스티커를 붙였다가 2026-12-10 사용자 결정으로 뺌
  // (“봉투에 하트가 잘 안 어울림”): 봉투가 이미 초대라는 뜻을 다 전하는데 하트가 뜻을 한 번 더 얹어
  // 96px 안에서 눈이 둘로 갈리고, 저채도 크림 봉투 위 고채도 오렌지라 제일 작은 것이 제일 먼저 보였다.
  // 편지 속지(P-01)의 하트는 종이를 봉한 스티커로 읽혀 그대로 둔다
  return (
    <Illustration
      name="status-invite-sent"
      className={`hg-auth__art hg-waitletter${className ? ` ${className}` : ''}`}
    />
  );
}
