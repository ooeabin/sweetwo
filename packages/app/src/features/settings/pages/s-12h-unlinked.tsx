import { updateMe } from '@sweetwo/api';
import { Illustration, QuestionLayout } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';

// S-12h 혼자 쓰기 전환(25 ‘S-12 계열 문구’, 08 7장 v2.2): 96px 상태 그림 자리(그림이 들어올 때까지 회색 빈 자리)
// + “연결이 해제됐어요” / “같이 쓰던 것만 지웠어요. 내 저금과 자산은 그대로예요” + 다시 연결 위치 안내 한 줄.
// ‘시작하기’ → 홈(서버가 만든 혼자 월급 계획을 이어 씀, 2026-11-30 ADR 0011. 예전 ‘같이 계열이면 O-30’은 없앰).
// 확정 뒤 처음 열 때 1회(홈이 onboarding_step 'S-12H'면 여기로).
export function S12hUnlinked() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return (
    <QuestionLayout
      hero={<Illustration name="status-unlinked" className="hg-auth__art" />}
      title={copy.unlinkedTitle}
      help={copy.unlinkedHelp}
      center
      primary={{ label: copy.startSolo, loading: busy }}
      onSubmit={async () => {
        if (busy) return;
        setBusy(true);
        try {
          await updateMe({ onboarding_step: 'O-55' });  // 온보딩 마지막 화면(2026-12-10 O-60 없앰)
          await qc.invalidateQueries();
          nav('/', { replace: true });
        } catch {
          toast(copy.failed);
          setBusy(false);
        }
      }}
    >
      <p className="hg-help" style={{ margin: 0, textAlign: 'center' }}>
        {copy.reconnectWhere}
      </p>
    </QuestionLayout>
  );
}
