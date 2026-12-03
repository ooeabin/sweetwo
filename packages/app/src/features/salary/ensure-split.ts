import { qk, saveSplit, type Goal, type Me } from '@sweetwo/api';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { recommendedDraft } from './split-draft';

/**
 * 월급 계획 템플릿이 아직 없는 사람이 W-01·W-11을 열면 그 자리에서 하나 만듦(2026-11-19 사용자 결정:
 * 월급이 0원이어도 막는 카드 없이 템플릿을 그대로 씀). 저금 항목이 없으면 줄 없는 빈 템플릿(2026-12-01 용돈 줄도 만들지 않음).
 * 온보딩이 끝에 만드는 것과 같은 추천값(온보딩 auto-split, 2026-12-03부터 추천 지출 줄 포함), 없을 때만 한 번.
 * 늘 공동 월급 계획(2026-11-30 ADR 0011). 연결 해제 대기에서는 만들지 않음(서버도 막음)
 */
export function useEnsureSplit(o: {
  enabled: boolean;
  me: Me | null | undefined;
  partner: Pick<Me, 'id' | 'monthly_income'> | null | undefined;
  goals: Goal[] | undefined;
}) {
  const qc = useQueryClient();
  const tried = useRef(false);
  const { enabled, me, partner, goals } = o;
  useEffect(() => {
    if (!enabled || tried.current || !me || !goals) return;
    tried.current = true;
    void (async () => {
      try {
        // 2026-12-03: 처음 만드는 템플릿은 추천 지출 줄까지(온보딩 끝과 같은 추천값)
        await saveSplit(recommendedDraft(me, goals, { partner: partner ?? null, spend: true }));
        await qc.invalidateQueries({ queryKey: qk.splits });
      } catch {
        /* 못 만들면 읽기 전용 템플릿으로 보임(다시 열면 한 번 더) */
      }
    })();
  }, [enabled, me, partner, goals, qc]);
}
