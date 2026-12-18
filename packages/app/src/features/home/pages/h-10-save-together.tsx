import {
  daysBetween,
  pickArtOf,
  savingArtKey,
  type HeroItem,
  type MarriageStatus,
} from '@sweetwo/core';
import { Illustration, SaveTogether, type SaveTogetherSlideProps } from '@sweetwo/ui';
import type { ReactNode } from 'react';
import { money, useMask } from '../../../shared/mask';
import { spoken } from '../../../shared/masked-text';
import { salaryCopy } from '../../salary';
import { copy } from '../copy';

/**
 * H-10 같이 모으기(19 ‘홈 v2.2’ 3번, 디자인 SaveTogether): 대표 저금(core pickHeroes, 최대 3칸 + 점).
 * 2026-11-26 사용자 결정 ‘같이 모으기 C안’(문장형): 진행 막대·보조 줄 없음. 칸 = 그림(core `savingArtKey`, 파일이 없으면 자리째 없음)
 * + 이름 + **매달 모을 금액**.
 * 2026-12-17 사용자 결정(목표 금액·이미 모은 금액·모은 금액 없애기): 모은 금액·이번 달 + 문장·남은 금액·퍼센트는 모두 없앴다.
 * 결혼 준비 중이면 머리 D-day 알약(예정일 없으면 “결혼식 날짜 알려 주기” → S-11h).
 * 사람 원은 머리 “같이 모으기” 바로 오른쪽 작은 겹친 Avatar(sm 24, ‘같이’ 저금은 연결이면 둘·미합류면 나, 주인 있는 저금은 그 사람 하나).
 * 2026-11-18: 누를 수 없는 정보 상자. 같이 모으기 항목이 하나도 없으면 홈이 이 상자를 그리지 않음
 */
export function H10SaveTogether({
  heroes,
  people,
  ownerDot,
  marriage,
  weddingDate,
  today,
  connected,
  go,
}: {
  heroes: HeroItem[];
  /** 사람(연결이면 둘, 미합류면 나). ‘같이’ 저금 칸 */
  people: ReactNode;
  /** 주인 있는 저금 칸의 그 사람 원 하나 */
  ownerDot: (userId: string) => ReactNode;
  marriage: MarriageStatus | null;
  weddingDate: string | null;
  today: string;
  /** 둘이 쓰는가(2026-12-07 ADR 0013 결정 8): 연결을 끊고 혼자 쓰면(`solo`) 제목이 ‘저축·투자’ */
  connected: boolean;
  go: (box: 'dday', to: string) => void;
}) {
  const { masked } = useMask();
  // 상자 제목: 둘이 쓰면 ‘같이 모으기’, 연결을 끊고 혼자 쓰면 ‘저축·투자’(2026-12-07 ADR 0013 결정 8)
  const title = connected ? copy.together : copy.alone;
  const won = (v: number) => money(v, masked);

  // 결혼 준비 중 D-day 알약(19 2번)
  const engaged = marriage === 'engaged';
  const dday = engaged && weddingDate ? daysBetween(today, weddingDate) : null;
  const head = !engaged ? undefined : dday !== null && dday >= 0 ? (
    <span className="hg-hubtile__badge">{dday === 0 ? copy.ddayToday : copy.dday(dday)}</span>
  ) : dday === null ? (
    <button
      type="button"
      className="hg-btn hg-btn--link"
      onClick={() => go('dday', '/settings/me/wedding')}
    >
      {copy.weddingDateAsk}
    </button>
  ) : undefined;

  type Slide = SaveTogetherSlideProps & { owners?: ReactNode };
  // 칸 왼쪽 그림 40px(파일이 없으면 Illustration이 null → 자리 없음, 2026-11-26).
  // 2026-12-18 ‘직접 정하기 아이콘’: 고른 아이콘(goal.art)이 먼저, 없으면 이름으로(종류 칩 그림, 그 밖 saving-custom)
  const art = (g: HeroItem['goal']) => (
    <Illustration
      name={pickArtOf('saving', g.art) ?? savingArtKey(g.name, salaryCopy.chipNames)}
      className="hg-together__art"
    />
  );

  // 2026-12-17: 칸은 이름 + 매달 모을 금액 한 줄(문장 줄 없음)
  const goalSlide = (g: HeroItem['goal']): Slide => ({
    owners: g.owner_user_id ? ownerDot(g.owner_user_id) : people,
    art: art(g),
    name: g.name,
    amount: copy.monthlyAmount(won(g.monthly)),
    label: spoken(copy.togetherLabel([g.name, copy.monthlyAmount(won(g.monthly))], title)),
  });

  return (
    <SaveTogether
      className="hg-hub__wide"
      title={title}
      label={title}
      head={head}
      variant="sentence"
      slides={heroes.map((h) => goalSlide(h.goal))}
    />
  );
}
