import type { ReactNode } from 'react';
import { Illustration, hasIllustration } from './Illustration';

// 자산 순위 줄(docs/design/components/RankRow.md): 제목(17/700) + 보조 줄(13) + 오른쪽 ›(2026-11-24 원 그래픽 “?%”·“중간” 없앰).
// 보조 줄 없이 제목만이면 이동만 하는 줄(2026-11-27 강약 기준): 15/400 ink-2 + ›, `hg-rankrow--link`
// 광고가 나오면 보조 줄 앞에 작은 ‘광고’ 표시(AdMob 보상형 광고 정책: 누르기 전 알림). 누를 수 없으면 onClick 없이
export function RankRow({
  title,
  action,
  ad,
  adLabel,
  art,
  onClick,
}: {
  title: ReactNode;
  action?: ReactNode;
  ad?: boolean;
  adLabel?: string;
  /** 제목 앞 20px 그림(2026-12-21 사용자 결정 “앞에 이모지만 하나 추가해 주자”). 파일이 없으면 자리도 없음 */
  art?: string;
  onClick?: () => void;
}) {
  const cls = action ? 'hg-rankrow' : 'hg-rankrow hg-rankrow--link';
  const body = (
    <>
      {art && hasIllustration(art) ? (
        <Illustration name={art} className="hg-rankrow__art" />
      ) : null}
      <span className="hg-rankrow__text">
        <span className="hg-rankrow__title">{title}</span>
        {action && (
          <span className="hg-rankrow__action">
            {ad && <span className="hg-rankrow__ad">{adLabel}</span>}
            {action}
          </span>
        )}
      </span>
      {onClick && <span className="hg-chevron" aria-hidden="true" />}
    </>
  );
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}
