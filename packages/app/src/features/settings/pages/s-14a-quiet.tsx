import { qk, updateMe } from '@sweetwo/api';
import { FormScreen, FormSection, HourField, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { copy, hourLabel } from '../copy';
import { useSettingsData } from '../data';

// S-14a 방해 금지 시간: 시작·끝 시(한국 시간). 기본 밤 10시 ~ 아침 8시. 저장 → S-14
// 2026-11-26 시작·끝 한 줄 두 개를 나란히, 누르면 시(0~23) 칸 시트(예전 휠)
// 2026-12-30 승인 시안: 질문 화면 대신 S-11a·b·c·i와 같은 한 화면 입력(FormScreen 머리 ‹ + 제목 “방해 금지 시간”,
// 묶음 제목 “알림을 받지 않을 시간”). 바꾼 게 없으면 ‘저장하기’ 꺼짐, 바꾸고 ‹로 나가면 확인창
export function S14aQuiet() {
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/notifications');
  const goBack = useBackOr('/settings/notifications');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [v, setV] = useState<{ start: number; end: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.me) return <QuestionSkeleton onBack={goBack} />;
  const saved = { start: d.me.quiet_start ?? 22, end: d.me.quiet_end ?? 8 };
  const cur = v ?? saved;
  const changed = cur.start !== saved.start || cur.end !== saved.end;
  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    try {
      await updateMe({ quiet_start: cur.start, quiet_end: cur.end });
      await qc.invalidateQueries({ queryKey: qk.me });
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
        title={copy.quiet}
        onBack={() => leaveAsk.tryLeave(changed, goBack)}
        primary={{ label: copy.save, disabled: !changed, loading: saving }}
        onSubmit={() => void save()}
      >
        <FormSection title={copy.quietSection}>
          <div className="hg-row" style={{ gap: 'var(--space-3)', alignItems: 'flex-start' }}>
            {(['start', 'end'] as const).map((k) => (
              <div key={k} className="hg-field" style={{ flex: 1, minWidth: 0 }}>
                <span className="hg-field__label" aria-hidden="true">
                  {k === 'start' ? copy.quietStart : copy.quietEnd}
                </span>
                <HourField
                  label={k === 'start' ? copy.quietStart : copy.quietEnd}
                  value={cur[k]}
                  format={hourLabel}
                  onChange={(h) => setV({ ...cur, [k]: h })}
                />
              </div>
            ))}
          </div>
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
