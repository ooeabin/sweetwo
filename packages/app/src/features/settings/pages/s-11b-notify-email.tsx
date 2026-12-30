import { qk, updateMe } from '@sweetwo/api';
import { EMAIL_MAX, NotifyEmail } from '@sweetwo/core';
import { Field, FormScreen, FormSection, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11b 알림 이메일 수정(Q5, 2026-11-04 S-11 줄 → 이 화면). 형식 검사만, 인증 메일 없음. 공백 제거·소문자 저장(NotifyEmail) → S-11.
// 2026-12-30 승인 시안: S-11c 내 월 수입과 같은 한 화면 입력(FormScreen 머리 ‹ + 제목, 밑줄 칸, 아래 고정 ‘저장하기’)
// + 칸 아래 늘 보이는 도움말 “로그인 이메일은 바뀌지 않아요”(형식 오류는 칸 바로 아래, 도움말은 그 아래)
export function S11bNotifyEmail() {
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const goBack = useBackOr('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [value, setValue] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.me) return <QuestionSkeleton onBack={goBack} />;
  const me = d.me;
  const v = value ?? me.notify_email ?? '';
  const parsed = NotifyEmail.safeParse(v);
  const ok = parsed.success && parsed.data !== me.notify_email;
  const error = v.trim() && !parsed.success ? copy.emailError : undefined;
  const save = async () => {
    if (!parsed.success || !ok || saving) return;
    setSaving(true);
    try {
      await updateMe({ notify_email: parsed.data });
      await qc.invalidateQueries({ queryKey: qk.me });
      toast(copy.saved);
      exit();
    } catch {
      toast(copy.failed);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <FormScreen
        title={copy.notifyEmailTitle}
        onBack={() => leaveAsk.tryLeave(value !== null, goBack)}
        primary={{ label: copy.save, disabled: !ok, loading: saving }}
        onSubmit={() => void save()}
      >
        <FormSection>
          <Field
            label={copy.notifyEmailLabel}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={EMAIL_MAX}
            value={v}
            onChange={(e) => setValue(e.target.value)}
            error={error}
            note={copy.notifyEmailHelp}
          />
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
