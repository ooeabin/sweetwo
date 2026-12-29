import type { CareDay } from '@sweetwo/api';
import { PersonDot } from '../../shared/person';
import { copy } from './copy';
import { useMe, usePartner, useSpace } from './data';

/**
 * 한 사람 일정이면 줄 오른쪽에 그 사람 프로필 사진(2026-12-28 사용자 결정).
 * ‘같이’ 일정과 혼자 쓰기에서는 아무것도 그리지 않는다
 */
export function useCarerDot() {
  const me = useMe();
  const partner = usePartner();
  const space = useSpace();
  const dot = (who: { id?: string; nickname?: string | null } | null, fallback: string) => (
    <PersonDot
      name={who?.nickname || fallback}
      starter={!!who?.id && space.data?.created_by === who.id}
      userId={who?.id}
      size="sm"
    />
  );
  return (care: CareDay) => {
    if (space.data?.couple_state !== 'connected') return undefined;
    // 2026-12-28 사용자 결정 ‘같이 하는 일정이면 프로필 겹쳐서 보여 주자’
    if (care.carer === 'together')
      return (
        <span className="hg-cal__pair">
          {dot(me.data ?? null, copy.carerMeFallback)}
          {dot(partner.data ?? null, copy.carerPartnerFallback)}
        </span>
      );
    const mine = care.carer === (me.data?.side === 'bride' ? 'bride' : 'groom');
    return mine
      ? dot(me.data ?? null, copy.carerMeFallback)
      : dot(partner.data ?? null, copy.carerPartnerFallback);
  };
}

