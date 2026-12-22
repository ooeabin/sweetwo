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
  tone,
  filled,
  count,
  onClick,
  ariaLabel,
}: {
  /** 폴더 그림 이름(없으면 그림 자리 없음, Illustrations 숨김 규칙) */
  art?: string;
  title: ReactNode;
  /** 합계(money 포맷) */
  value: ReactNode;
  /** 자산/부채 구분(테두리·탭 색 살짝 달라짐은 토큰으로) */
  tone?: 'asset' | 'debt';
  /**
   * 안에 파일이 있으면 종이가 끼워진 모양(2026-12-22 사용자 결정 “파일이 들어 있는 폴더는
   * 폴더 안에 문서 낀 것처럼 진짜 폴더같이”): 폴더 그림 뒤로 파일 그림(`hub-file`)이 살짝 올라와 보인다
   */
  filled?: boolean;
  /**
   * 폴더 그림 안에 적는 파일 수(2026-12-22 사용자 결정 “파일 몇 개 들어 있는지는 폴더 안에서 보이면 좋겠는데
   * 폴더가 꾸며진 느낌으로”): 보조 줄에 글로 쓰지 않고 폴더 앞면에 숫자 하나로 얹는다
   */
  count?: number;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  // 2026-12-22 사용자 결정 “폴더에 문서 있는 모습도 예쁘게”: 파일이 들어 있는 폴더는 서류가 꽂힌 그림으로 바꾼다
  // (`{art}-full`, 없으면 빈 폴더 그림 그대로)
  const full = filled && art ? `${art}-full` : undefined;
  return (
    <button
      type="button"
      className={tone ? `hg-folder hg-folder--${tone}` : 'hg-folder'}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {art && hasIllustration(art) ? (
        <span className="hg-folder__art">
          {count !== undefined && count > 0 && (
            <span className="hg-folder__n" aria-hidden="true">
              {count}
            </span>
          )}
          <Illustration name={full && hasIllustration(full) ? full : art} />
        </span>
      ) : null}
      <span className="hg-folder__text">
        <span className="hg-folder__title">{title}</span>
        <span className="hg-folder__value">{value}</span>
      </span>
    </button>
  );
}
