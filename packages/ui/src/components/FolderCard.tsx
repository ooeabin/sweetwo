import type { ReactNode } from 'react';
import { Illustration, hasIllustration } from './Illustration';

// 폴더 카드(docs/design/components/FolderCard.md). 자산 관리 F-01에서 한 side(자산/부채) 폴더 하나.
// 2026-12-21 사용자 결정 “진짜 폴더들이 있는 것처럼 구성하자, 한 줄에 두 개씩”: 파일 탐색기처럼
// **세로 타일**이다 — 큰 폴더 그림 위, 이름 아래(15/700), 그 아래 합계(13 slate). 카드 테두리·그림자는 없다.
// 전체가 버튼이고 누르면 그 묶음 폴더(F-02 `?grp=`)로 간다.
// 디자인 시스템 플랫 톤(흰 카드 + 옅은 테두리 + 은은한 위 탭 모양). 새 hex·임의 px 없이 토큰·기존 radius만.
export function FolderCard({
  art,
  title,
  value,
  who,
  tone,
  onClick,
  ariaLabel,
}: {
  /** 폴더 그림 이름(없으면 그림 자리 없음, Illustrations 숨김 규칙) */
  art?: string;
  title: ReactNode;
  /** 합계(money 포맷) */
  value: ReactNode;
  /** 누구 것이 들었는지(작은 프로필 사진들, 2026-12-21 ‘전체’ 칩에서만) */
  who?: ReactNode;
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
          {/* 누구 것이 들었는지는 글이 세 줄이 되지 않게 폴더 그림 위에 작게 얹는다(2026-12-21) */}
          {who}
        </span>
      ) : null}
      <span className="hg-folder__text">
        <span className="hg-folder__title">{title}</span>
        <span className="hg-folder__value">{value}</span>
      </span>
    </button>
  );
}
