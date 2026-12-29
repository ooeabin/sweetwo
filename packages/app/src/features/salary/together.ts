import {
  fetchSavingNotes,
  moneyInKeys,
  qk,
  savingKeys,
  subscribeMoneyIns,
  subscribeSavingNotes,
} from '@sweetwo/api';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

// 같이 모으기와 돈 기록 데이터(20 ‘월급 탭 v2.2’ W-10·W-14·W-20, ADR 0009).
// 2026-12-17 사용자 결정으로 ‘모은 금액’이 없어져 돈 움직임 쪽은 모두 뺐다.

// 2026-12-17 사용자 결정 ‘모은 금액 없애기’: 돈 움직임(goal_move)과 사유 읽기는 없앴다

/** 저금 하나의 사용할 곳 메모 */
export const useSavingNotes = (o: { goalId: string }) =>
  useQuery({
    queryKey: qk.savingNotes(o),
    queryFn: () => fetchSavingNotes(o),
    enabled: !!o.goalId,
  });

/** 사용할 곳 메모가 바뀐 뒤 다시 읽기(저축·투자, 메모) */
export const refreshSaving = (qc: QueryClient) =>
  Promise.all(
    [...savingKeys, ['pay_check_line'], ['pay_checklist']].map((k) =>
      qc.invalidateQueries({ queryKey: [...k] }),
    ),
  );

/** 수입 입력하기 뒤 */
export const refreshMoneyIn = (qc: QueryClient) =>
  Promise.all(moneyInKeys.map((k) => qc.invalidateQueries({ queryKey: [...k] })));

/**
 * 상대가 사용할 곳 메모를 바꾸면(Realtime saving_note) 바로 다시 읽음. 수입 입력하기(money_in)도.
 * W-10, W-14에서 한 번
 */
export function useTogetherRealtime(spaceId: string | null | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!spaceId) return;
    const offs = [
      subscribeSavingNotes(spaceId, () => void qc.invalidateQueries({ queryKey: ['saving_note'] })),
      subscribeMoneyIns(spaceId, () => void refreshMoneyIn(qc)),
    ];
    return () => offs.forEach((off) => off());
  }, [spaceId, qc]);
}
