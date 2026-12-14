import { qk, updateMe } from '@sweetwo/api';
import { sameNickname } from '@sweetwo/core';
import { QuestionLayout, ShortText, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11a 호칭(Q5): “내 이름이나 애칭을 알려 주세요”, O-03 규칙(10자). 바꾸면 파트너 화면 호칭도 바뀜 → S-11
export function S11aNickname() {
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const goBack = useBackOr('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [value, setValue] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.me)
    return <QuestionSkeleton title={copy.nicknameQ} onBack={goBack} />;
  const v = value ?? d.me.nickname ?? '';
  // 파트너와 같은 이름은 막는다(P-03과 같은 규칙, 2026-12-11)
  const partner = d.c?.partnerName ?? '';
  const taken = sameNickname(v, partner);
  const ok = !!v.trim() && v.trim() !== d.me.nickname && !taken;
  return (
    <QuestionLayout
      title={copy.nicknameQ}
      onBack={() => leaveAsk.tryLeave(value !== null, goBack)}
      primary={{ label: copy.save, disabled: !ok, loading: saving }}
      onSubmit={async () => {
        if (!ok || saving) return;
        setSaving(true);
        try {
          await updateMe({ nickname: v.trim() });
          await qc.invalidateQueries({ queryKey: qk.me });
          exit();
        } catch {
          toast(copy.saveFailed);
        } finally {
          setSaving(false);
        }
      }}
    >
      <ShortText
        label={copy.nickname}
        value={v}
        onChange={setValue}
        max={10}
        autoFocus={false}
        error={taken ? copy.nicknameTaken(partner) : undefined}
      />
      {leaveAsk.modal}
    </QuestionLayout>
  );
}
