import { sharedCopy } from '../../shared/copy';

/**
 * 못 불러옴 카드(13 공통 상태 7번, 2026-11-25 구역 7 CS-07): “잠시 문제가 생겼어요” + ‘다시 시도’(다시 요청).
 * 2026-12-01 사용자 결정: 설명 줄 “다시 시도해 주세요”는 없애고(빈 상태 규칙과 같게 제목 한 줄 + 다음 행동 하나),
 * ‘다시 시도’는 글자 버튼이 아니라 작은 주 버튼(카드의 유일한 행동이라 버튼으로 보여야 함).
 * 화면 전체를 못 불러올 때(LoadErrorFrame), 한 자리만 못 불러올 때(월급 탭·캘린더 본문), 홈 상자가 모두 이 카드 하나.
 */
export function LoadErrorCard({
  onRetry,
  className,
}: {
  onRetry: () => void;
  /** 홈 격자에서 두 칸 차지 등 자리 클래스(hg-hub__wide) */
  className?: string;
}) {
  return (
    <section
      className={['hg-card', 'hg-card--fill', 'hg-stack', className].filter(Boolean).join(' ')}
      role="status"
    >
      <p className="hg-card__title">{sharedCopy.errorTitle}</p>
      <button
        type="button"
        className="hg-btn hg-btn--primary hg-btn--sm hg-card__retry"
        onClick={onRetry}
      >
        {sharedCopy.retry}
      </button>
    </section>
  );
}
