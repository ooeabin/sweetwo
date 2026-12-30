import { qk, updateSpace } from '@sweetwo/api';
import { normalizeMarriage, RELATIONS, type Relation } from '@sweetwo/core';
import { ChoiceCards, FormScreen, FormSection, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { flowStep, useFlowExit } from '../../../shared/flow-exit';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

const isRelation = (v: string | null): v is Relation =>
  (RELATIONS as readonly string[]).includes(v ?? '');

// S-11g 두 사람 사이(2026-12-30 사용자 승인 시안: 한 화면 입력 FormScreen, O-11과 같은 그림 카드 3개).
// 고르기만으로는 저장·이동하지 않는다 — 고른 뒤 아래 주 버튼으로 확정한다.
// - 지금 값 그대로면 주 버튼 꺼짐
// - 연애 중이에요 → ‘저장하기’(날짜 없이 사이만, 결혼 날짜는 지움). 저장된 결혼 날짜가 있을 때만 지워진다는 안내 한 줄
// - 결혼했어요·결혼 준비 중이에요 → ‘다음’ → S-11h(O-12b와 같은 결혼 날짜 질문)에서 사이와 날짜를 함께 저장.
//   저장된 결혼 날짜가 있을 때만 다음 화면에서 바뀐다는 안내 한 줄
// - 날짜 화면에서 뒤로 와도 고른 것이 남게 ?pick=에 적어 둔다(기록 자리를 바꿔치기, W-02와 같은 방식)
// - 고른 채 ‹로 떠나면 확인창(확인창 기준 ②)
// 연애를 시작한 날은 사이와 따로(S-11 줄이 늘 보임)라 사이를 바꿔도 그대로.
// 예전 값 ‘아직 안 정했어요’(undecided)는 DB에 그대로 두고 여기서는 고른 것 없이 보여 다시 고르게 함.
export function S11gMarriage() {
  const nav = useNavigate();
  const loc = useLocation();
  const [params, setParams] = useSearchParams();
  const goBack = useBackOr('/settings/me');
  // 저장하고 나갈 때는 되돌아간다(흐름을 기록에 남기지 않음, shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const qc = useQueryClient();
  const d = useSettingsData();
  const leaveAsk = useLeaveConfirm();
  const pickParam = params.get('pick');
  const [picked, setPicked] = useState<Relation | null>(isRelation(pickParam) ? pickParam : null);
  const [saving, setSaving] = useState(false);
  if (d.loading || !d.space) return <QuestionSkeleton onBack={goBack} fields={3} />;
  const sp = d.space;
  const current = normalizeMarriage(sp.marriage_status);
  const saved = isRelation(current) ? current : null;
  const choice = picked ?? saved;
  const changed = choice !== null && choice !== saved;
  // 저장된 결혼 날짜(예전 예정 연·월 값도 날짜로 침)
  const hasWeddingDate = !!sp.wedding_date || !!sp.wedding_month;
  // 안내 문구의 날짜 이름은 저장된 사이를 따름(준비 중이었으면 결혼식 날짜)
  const dateKind = saved === 'engaged' ? 'engaged' : 'married';
  const note =
    !changed || !hasWeddingDate
      ? null
      : choice === 'dating'
        ? copy.marriageClearNote[dateKind]
        : copy.marriageReplaceNote[choice === 'engaged' ? 'engaged' : 'married'];
  const toDate = changed && choice !== 'dating';

  const saveDating = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateSpace({ marriage_status: 'dating', wedding_date: null, wedding_month: null });
      await Promise.all([qk.space, qk.careDays].map((k) => qc.invalidateQueries({ queryKey: k })));
      // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장(되돌리기 Toast 없앰)
      toast(copy.saved);
      exit();
    } catch {
      toast(copy.saveFailed);
      setSaving(false);
    }
  };

  const submit = () => {
    if (!changed || !choice) return;
    if (choice === 'dating') return void saveDating();
    // 뒤로 와도 고른 것이 남게 이 기록 자리에 적어 두고(바꿔치기라 기록 수는 그대로),
    // 다음 단계(S-11h 날짜)로. 끝나면 두 화면을 되돌아가 ‘내 정보’로 나간다(기록에 안 남음)
    setParams({ pick: choice }, { replace: true, state: loc.state });
    nav(`/settings/me/wedding?status=${choice}`, { state: flowStep(loc.state) });
  };

  return (
    <>
      <FormScreen
        title={copy.marriage}
        onBack={() => leaveAsk.tryLeave(changed, goBack)}
        primary={{
          label: toDate ? copy.next : copy.save,
          disabled: !changed,
          loading: saving,
        }}
        onSubmit={submit}
      >
        <FormSection title={copy.marriageNowQ}>
          <ChoiceCards<Relation>
            label={copy.marriageNowQ}
            value={choice}
            onChange={setPicked}
            autoAdvance={false}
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
          {note && (
            <p className="hg-help" role="status">
              {note}
            </p>
          )}
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
