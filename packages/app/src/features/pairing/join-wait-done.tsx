import { qk, updateMe } from '@sweetwo/api';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/**
 * 대기(P-WAIT) 끝: 시작한 사람이 월급 계획을 만들면 대기 없이 홈(18 ‘파트너 합류 v3’, 예전 ‘대기 뒤 이어서 P-04’ 없음).
 * 합류한 사람 용돈 줄은 시작한 사람이 만든 공동 월급 계획 추천값에 이미 있음. 멈춘 화면 기록만 대기에서 꺼내고 홈을 다시 그림
 */
export function useJoinWaitDone(on: boolean) {
  const qc = useQueryClient();
  const sent = useRef(false);
  useEffect(() => {
    if (!on || sent.current) return;
    sent.current = true;
    void updateMe({ onboarding_step: 'P-06' })
      .then(() => qc.invalidateQueries({ queryKey: qk.me }))
      .catch(() => {
        sent.current = false;
      });
  }, [on, qc]);
}
