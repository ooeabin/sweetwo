import { qk, updateSpace } from '@sweetwo/api';
import { normalizeMarriage, RELATIONS, type Relation } from '@sweetwo/core';
import { ChoiceCards, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { flowStep, useFlowExit } from '../../../shared/flow-exit';
import { carryToast, toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11g 두 사람 사이(Q1, O-11과 같은 3지선다, 2026-11-30 ‘같이 살아요’는 ‘연애 중이에요’로 합침): 결혼했어요·결혼 준비 중이에요는
// 이어서 S-11h(O-12b와 같은 질문: 했어요 = 결혼한 날, 준비 중 = 결혼식)에서 상태와 날짜를 함께 저장.
// 연애를 시작한 날은 사이와 따로(S-11 줄이 늘 보임, 2026-11-30 사용자 수정)라 사이를 바꿔도 그대로.
// 연애 중이에요는 날짜 없이 바로 저장하고 돌아감 + Toast ‘되돌리기’, 실패하면 이 화면에 남고 안내(2026-11-12 QA 11구간 S11-11).
// 예전 값 ‘아직 안 정했어요’(undecided)는 DB에 그대로 두고(옮기지 않음) 여기서는 고른 것 없이 보여 다시 고르게 함.
export function S11gMarriage() {
  const nav = useNavigate();
  const loc = useLocation();
  const goBack = useBackOr('/settings/me');
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [saving, setSaving] = useState(false);
  if (d.loading || !d.space)
    return (
      <QuestionSkeleton title={copy.marriageQ} onBack={goBack} fields={3} />
    );
  const sp = d.space;
  const current = normalizeMarriage(sp.marriage_status);
  const saved = (RELATIONS as readonly string[]).includes(current ?? '')
    ? (current as Relation)
    : null;
  const saveNoDate = async (status: 'dating') => {
    if (saving) return;
    setSaving(true);
    try {
      await updateSpace({ marriage_status: status, wedding_date: null, wedding_month: null });
      await Promise.all([qk.space, qk.careDays].map((k) => qc.invalidateQueries({ queryKey: k })));
      // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장(되돌리기 Toast 없앰)
      carryToast(copy.saved);
      exit();
    } catch {
      toast(copy.saveFailed);
      setSaving(false);
    }
  };
  return (
    <QuestionLayout title={copy.marriageQ} onBack={goBack}>
      <ChoiceCards<Relation>
        label={copy.marriageQ}
        value={saved}
        onChange={() => undefined}
        onPick={(v) => {
          if (v === saved) exit();
          else if (v === 'dating') void saveNoDate(v);
          // 다음 단계(S-11h 날짜)로. 끝나면 두 화면을 되돌아가 ‘내 정보’로 나간다(기록에 안 남음)
          else nav(`/settings/me/wedding?status=${v}`, { state: flowStep(loc.state) });
        }}
        options={RELATIONS.map((k) => ({
          value: k,
          label: copy.marriageValue[k],
          // O-11과 같은 선택지 그림(Illustrations ‘선택지 그림’)
          icon: (
            {
              married: 'choice-married',
              engaged: 'choice-engaged',
              dating: 'choice-dating',
            } as const
          )[k],
        }))}
      />
    </QuestionLayout>
  );
}
