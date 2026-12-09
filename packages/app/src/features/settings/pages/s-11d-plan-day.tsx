import { qk, setJointCycleDay } from '@sweetwo/api';
import { coupleBaseDay, partnerLabel, type BaseDay } from '@sweetwo/core';
import { ChoiceCards, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useBackOr } from '../../../shared/back-or';
import { useFlowExit } from '../../../shared/flow-exit';
import { useLeaveConfirm } from '../../../shared/confirm';
import { carryToast, toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

const key = (d: BaseDay) => (d === 'last' ? 'last' : String(d));
const label = (d: BaseDay) => (d === 'last' ? copy.lastDay : copy.dayN(d));

// S-11d 체크리스트 만드는 날(Q1, 합쳐서 + 파트너 합류만): 찬우 월급날 / 예빈 월급날, 기본 = 늦은 날.
// 바로 적용 + 상대 알림(서버). 이번 사이클 끝 = 새 기준일 전날, 다음 체크리스트는 새 기준일에(07 3장). 해제 대기 중엔 못 바꿈.
export function S11dPlanDay() {
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const goBack = useBackOr('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [v, setV] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.c || !d.space) return <QuestionSkeleton />;
  const { c, space: sp } = d;
  const current: BaseDay | null =
    sp.joint_cycle_day === null
      ? coupleBaseDay(c)
      : sp.joint_cycle_day === 31
        ? 'last'
        : sp.joint_cycle_day;
  const days = [
    c.myPayday !== null ? { day: c.myPayday, name: c.myName } : null,
    c.partnerPayday !== null ? { day: c.partnerPayday, name: partnerLabel(c.partnerName) } : null,
  ].filter((x): x is { day: BaseDay; name: string } => !!x);
  const options = days.filter((x, i) => days.findIndex((y) => key(y.day) === key(x.day)) === i);
  const cur = v ?? (current === null ? null : key(current));
  const chosen = options.find((x) => key(x.day) === cur);
  const locked = sp.couple_state === 'unlink_pending';
  const changed = !!chosen && cur !== (current === null ? null : key(current));

  return (
    <QuestionLayout
      title={copy.planDayQ}
      help={locked ? copy.unlinkPendingLocked : undefined}
      onBack={() => leaveAsk.tryLeave(v !== null, goBack)}
      primary={{ label: copy.save, disabled: !changed || locked, loading: saving }}
      onSubmit={async () => {
        if (!chosen || !changed || saving || locked) return;
        setSaving(true);
        try {
          await setJointCycleDay(chosen.day === 'last' ? 31 : chosen.day);
          await Promise.all(
            [qk.space, ['pay_checklist']].map((k) => qc.invalidateQueries({ queryKey: k })),
          );
          carryToast(copy.planDaySaved);
          exit();
        } catch {
          toast(copy.saveFailed);
        } finally {
          setSaving(false);
        }
      }}
    >
      {options.length === 1 && options[0] ? (
        // 2026-11-24 구역 5: 고를 게 하나면 카드 줄 + 체크 원 대신 글자 한 줄(두 사람 월급날이 같을 때)
        <p className="hg-text">{copy.paydayOf(options[0].name, label(options[0].day))}</p>
      ) : (
        <ChoiceCards<string>
          label={copy.planDayQ}
          value={cur}
          onChange={setV}
          autoAdvance={false}
          options={options.map((x) => ({
            value: key(x.day),
            label: copy.paydayOf(x.name, label(x.day)),
            disabled: locked,
          }))}
        />
      )}
      {leaveAsk.modal}
    </QuestionLayout>
  );
}
