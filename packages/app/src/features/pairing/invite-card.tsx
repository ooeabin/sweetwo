import { QuestionLayout, WaitLetter } from '@sweetwo/ui';
import type { ReactNode } from 'react';
import { copy } from './copy';

/**
 * 받은 초대 카드(P-01·A-07, 2026-12-31 확정 시안): 96px 편지봉투 + 제목 “{이름}님이 초대했어요”
 * + 아래 15 `ink-2` 인용문(고정 편지 문장) + 아래 버튼 하나.
 * O-70 ‘초대 미리보기’도 이 틀을 그대로 써서 파트너가 받을 화면과 똑같이 보인다(`label` = 봉투 위 작은 회색 이름표).
 * 화면 동작(수락, 닫기)은 부르는 쪽이 `primary`·`onSubmit`으로 정한다
 */
export function InviteCard({
  inviter,
  label,
  primary,
  onSubmit,
  children,
}: {
  inviter: string;
  label?: string;
  primary: { label: string; loading?: boolean; variant?: 'primary' | 'secondary' };
  onSubmit: () => void;
  children?: ReactNode;
}) {
  return (
    <QuestionLayout
      hero={
        label ? (
          <div className="hg-invite-hero">
            <p className="hg-invite-eyebrow">{label}</p>
            <WaitLetter />
          </div>
        ) : (
          <WaitLetter />
        )
      }
      title={copy.invitedTitle(inviter)}
      help={<span className="hg-invite-quote">{copy.invitedQuote}</span>}
      center
      primary={primary}
      onSubmit={onSubmit}
    >
      {children}
    </QuestionLayout>
  );
}
