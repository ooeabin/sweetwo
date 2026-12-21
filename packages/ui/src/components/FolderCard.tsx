import type { ReactNode } from 'react';
import { Icon } from './Icon';
import { Illustration, hasIllustration } from './Illustration';

// 폴더 카드(docs/design/components/FolderCard.md). 자산 관리 F-01에서 한 side(자산/부채) 폴더 하나.
// 카드 전체가 버튼: 왼쪽 폴더 그림 + 제목(15/700) + 합계(17/700), 오른쪽에 항목 수(13 stone) + ›.
// 2026-12-21 사용자 결정 “항목 개수는 화살표 왼쪽 옆으로 배치”: 항목 수는 합계 아래가 아니라 › 바로 왼쪽에 둔다.
// 디자인 시스템 플랫 톤(흰 카드 + 옅은 테두리 + 은은한 위 탭 모양). 새 hex·임의 px 없이 토큰·기존 radius만.
export function FolderCard({
  art,
  title,
  value,
  count,
  tone,
  onClick,
  ariaLabel,
}: {
  /** 폴더 그림 이름(없으면 그림 자리 없음, Illustrations 숨김 규칙) */
  art?: string;
  title: ReactNode;
  /** 합계(money 포맷) */
  value: ReactNode;
  /** 항목 수 보조 줄(“3개”) */
  count?: ReactNode;
  /** 자산/부채 구분(테두리·탭 색 살짝 달라짐은 토큰으로) */
  tone?: 'asset' | 'debt';
  onClick?: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      className={tone ? `hg-folder hg-folder--${tone}` : 'hg-folder'}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {art && hasIllustration(art) ? (
        <span className="hg-folder__art">
          <Illustration name={art} />
        </span>
      ) : null}
      <span className="hg-folder__text">
        <span className="hg-folder__title">{title}</span>
        <span className="hg-folder__value">{value}</span>
      </span>
      <span className="hg-folder__right">
        {count !== undefined && <span className="hg-folder__count">{count}</span>}
        <Icon name="chevron-right" size={20} className="hg-folder__chev" />
      </span>
    </button>
  );
}
