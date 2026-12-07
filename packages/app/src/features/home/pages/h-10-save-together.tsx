import type { PayCheckLine } from '@sweetwo/api';
import {
  daysBetween,
  kstDateOf,
  savingMonthGain,
  savingPct,
  savingArtKey,
  savingRemain,
  type GoalMovePublic,
  type HeroItem,
  type MarriageStatus,
} from '@sweetwo/core';
import {
  Illustration,
  SaveTogether,
  type SaveTogetherSay,
  type SaveTogetherSlideProps,
} from '@sweetwo/ui';
import type { ReactNode } from 'react';
import { money, useMask } from '../../../shared/mask';
import { spoken } from '../../../shared/masked-text';
import { salaryCopy } from '../../salary';
import { copy } from '../copy';

/**
 * H-10 같이 모으기(19 ‘홈 v2.2’ 3번, 디자인 SaveTogether): 대표 저금(core pickHeroes, 최대 3칸 + 점).
 * 2026-11-26 사용자 결정 ‘같이 모으기 C안’(문장형): 진행 막대·보조 줄 없음. 칸 = 그림(core `savingArtKey`, 파일이 없으면 자리째 없음)
 * + 이름표(저금 이름) → 큰 숫자 모은 금액 → 문장 한 줄: 목표 금액이 있으면 “목표까지 n원 남았어요”(금액만 오렌지),
 * 다 모았으면 “다 모았어요”, 목표 금액이 없으면 “이번 달 +n원 모았어요”, 둘 다 없으면 문장 없음.
 * 기한 “…까지 n원 더 필요해요”는 화면 읽기에만. 묶음 칸·퍼센트만·멈춤 변형은 2026-11-30 없앰(ADR 0011).
 * 결혼 준비 중이면 머리 D-day 알약(예정일 없으면 “결혼식 날짜 알려 주기” → S-11h).
 * 사람 원은 머리 “같이 모으기” 바로 오른쪽 작은 겹친 Avatar(sm 24, ‘같이’ 저금은 연결이면 둘·미합류면 나, 주인 있는 저금은 그 사람 하나).
 * 2026-11-18: 누를 수 없는 정보 상자. 같이 모으기 항목이 하나도 없으면 홈이 이 상자를 그리지 않음
 */
export function H10SaveTogether({
  heroes,
  savedOf,
  people,
  ownerDot,
  marriage,
  weddingDate,
  today,
  month,
  moves,
  connected,
  go,
}: {
  heroes: HeroItem[];
  /** 저금 모은 금액(goal_saved) */
  savedOf: (id: string) => number;
  /** 사람(연결이면 둘, 미합류면 나). ‘같이’ 저금 칸 */
  people: ReactNode;
  /** 주인 있는 저금 칸의 그 사람 원 하나 */
  ownerDot: (userId: string) => ReactNode;
  marriage: MarriageStatus | null;
  weddingDate: string | null;
  today: string;
  /** 이번 달(대표 사이클) 범위와 확인 목록 줄(‘이번 달 +’) */
  month: { from: string; to: string; lines: PayCheckLine[] };
  moves: GoalMovePublic[];
  /** 둘이 쓰는가(2026-12-07 ADR 0013 결정 8): 연결을 끊고 혼자 쓰면(`solo`) 제목이 ‘저축·투자’ */
  connected: boolean;
  go: (box: 'dday', to: string) => void;
}) {
  const { masked } = useMask();
  // 상자 제목: 둘이 쓰면 ‘같이 모으기’, 연결을 끊고 혼자 쓰면 ‘저축·투자’(2026-12-07 ADR 0013 결정 8)
  const title = connected ? copy.together : copy.alone;
  const won = (v: number) => money(v, masked);
  const gain = (ids: string[]) =>
    savingMonthGain(ids, {
      lines: month.lines,
      moves: moves.map((m) => ({ ...m, on: kstDateOf(m.created_at) })),
      from: month.from,
      to: month.to,
    });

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
  // 칸 왼쪽 그림 40px(파일이 없으면 Illustration이 null → 자리 없음, 2026-11-26)
  const art = (name: string) => (
    <Illustration
      name={savingArtKey(name, salaryCopy.chipNames, salaryCopy.chipAliases)}
      className="hg-together__art"
    />
  );

  // C안 문장 한 줄(2026-11-26 사용자 결정 ‘같이 모으기 C안’): 다 모음 → 목표 금액까지 남은 금액
  // → 목표 금액이 없으면 이번 달 + → 둘 다 없으면 문장 없음
  const sayOf = (o: {
    done: boolean;
    pct: number | null;
    target: number | null;
    saved: number;
    gain: number;
  }): SaveTogetherSay | undefined => {
    if (o.done) return copy.doneBadge;
    if (o.target !== null)
      return { lead: copy.leftLead, em: won(Math.max(0, o.target - o.saved)), tail: copy.leftTail };
    return o.gain > 0 ? copy.monthSaved(won(o.gain)) : undefined;
  };

  const goalSlide = (g: HeroItem['goal']): Slide => {
    const saved = savedOf(g.id);
    const pct = savingPct(saved, g.target_amount);
    const say: string[] = [g.name, won(saved)];
    if (g.target_amount !== null && pct !== null) say.push(copy.targetPctLabel(pct));
    // 기한 “…까지 n원 더 필요해요”는 칸에 쓰지 않고 화면 읽기에만(2026-11-20, C안도 그대로)
    const r = savingRemain({ target: g.target_amount, saved, deadline: g.deadline });
    if (r) say.push(copy.remain(r.deadline, won(r.remain)));
    return {
      owners: g.owner_user_id ? ownerDot(g.owner_user_id) : people,
      art: art(g.name),
      name: g.name,
      amount: won(saved),
      bar: null,
      say: sayOf({
        done: g.target_amount !== null && saved >= g.target_amount,
        pct,
        target: g.target_amount,
        saved,
        gain: gain([g.id]),
      }),
      label: spoken(copy.togetherLabel(say, title)),
    };
  };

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
