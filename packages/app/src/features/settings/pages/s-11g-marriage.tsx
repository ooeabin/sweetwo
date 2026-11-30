import { normalizeMarriage, RELATIONS, type Relation } from '@sweetwo/core';
import { ChoiceCards, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11g 두 사람 사이(Q1, O-11과 같은 3지선다, 2026-11-30 ‘같이 살아요’는 ‘연애 중이에요’로 합침).
// 2026-11-30 사용자 결정: 사이를 바꾸면 모두 이어서 S-11h(O-12와 같은 날짜 질문: 결혼한 날 / 결혼식 / 연애를 시작한 날)에서
// 사이와 날짜를 함께 저장(‘나중에 입력할게요’ = 날짜 없이). 같은 사이를 다시 고르면 그냥 돌아감.
// 예전 값 ‘아직 안 정했어요’(undecided)는 DB에 그대로 두고(옮기지 않음) 여기서는 고른 것 없이 보여 다시 고르게 함.
const ART = {
  married: 'choice-married',
  engaged: 'choice-engaged',
  dating: 'choice-dating',
} as const satisfies Record<Relation, string>;

export function S11gMarriage() {
  const nav = useNavigate();
  const d = useSettingsData();
  if (d.loading || !d.space)
    return (
      <QuestionSkeleton title={copy.marriageQ} onBack={() => nav('/settings/me')} fields={3} />
    );
  const current = normalizeMarriage(d.space.marriage_status);
  const saved = (RELATIONS as readonly string[]).includes(current ?? '')
    ? (current as Relation)
    : null;
  return (
    <QuestionLayout title={copy.marriageQ} onBack={() => nav('/settings/me')}>
      <ChoiceCards<Relation>
        label={copy.marriageQ}
        value={saved}
        onChange={() => undefined}
        onPick={(v) => nav(v === saved ? '/settings/me' : `/settings/me/wedding?status=${v}`)}
        options={RELATIONS.map((k) => ({
          value: k,
          label: copy.marriageValue[k],
          // O-11과 같은 선택지 그림(Illustrations ‘선택지 그림’)
          icon: ART[k],
        }))}
      />
    </QuestionLayout>
  );
}
