import { qk, updateMe } from '@sweetwo/api';
import { birthYearRange } from '@sweetwo/core';
import {
  FormScreen,
  FormSection,
  QuestionSkeleton,
  YearField,
  pickLabels,
  type PickLabels,
} from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// 비어 있는 한 줄과 시트 주 버튼(아직 안 골랐을 때) 글자는 “연도 선택”(2026-12-30 승인 시안)
const yearLabels: PickLabels = {
  ...pickLabels,
  placeholderYear: copy.birthYearPick,
  none: copy.birthYearPick,
};

// S-11i 출생연도. 본인만, 상대 알림 없음. 2026-11-10 온보딩 O-13을 빼고 자산 순위 F-08에서도 엶(?from=rank → 저장·뒤로 F-08)
// 2026-12-30 승인 시안: S-11a·b·c와 같은 한 화면 입력(FormScreen 머리 ‹ + “출생연도 입력”/“출생연도 수정”,
// 질문 줄 “출생연도” + 연도 한 줄 + 도움말, 아래 고정 ‘저장하기’). 처음 입력은 한 줄도 시트도 고른 해 없이 시작하고
// (시트는 올해 − 30 근처로 스크롤만) 직접 골라야 저장된다 — 2026-11-13 ‘처음 위치 그대로 저장’은 이 결정으로 바꿈
export function S11iBirthYear() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const backTo = params.get('from') === 'rank' ? '/assets/rank' : '/settings/me';
  const goBack = useBackOr(backTo);
  const qc = useQueryClient();
  const d = useSettingsData();
  const [b, setB] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  if (d.loading || !d.me) return <QuestionSkeleton onBack={goBack} />;
  const range = birthYearRange();
  const saved = d.me.birth_year ?? null;
  const y = b ?? saved;
  const save = async () => {
    if (y === null || y === saved || saving) return;
    setSaving(true);
    try {
      await updateMe({ birth_year: y });
      await qc.invalidateQueries({ queryKey: qk.me });
      toast(copy.saved);
      nav(backTo, { replace: true });
    } catch {
      toast(copy.failed);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <FormScreen
        title={saved === null ? copy.birthYearTitleNew : copy.birthYearTitleEdit}
        onBack={() => leaveAsk.tryLeave(b !== null, goBack)}
        primary={{ label: copy.save, disabled: y === null || y === saved, loading: saving }}
        onSubmit={() => void save()}
      >
        <FormSection title={copy.birthYearRow}>
          <YearField
            label={copy.birthYearRow}
            value={y}
            onChange={setB}
            minYear={range.min}
            maxYear={range.max}
            initial={saved ?? range.max - 12}
            labels={yearLabels}
            help={copy.birthYearHelp}
          />
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
