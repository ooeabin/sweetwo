import { qk, updateMe } from '@sweetwo/api';
import { birthYearRange } from '@sweetwo/core';
import { FormScreen, FormSection, QuestionSkeleton, YearField } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11i 출생연도. 본인만, 상대 알림 없음. 2026-11-10 온보딩 O-13을 빼고 자산 순위 F-08에서도 엶(?from=rank → 저장·뒤로 F-08)
// 2026-12-30 승인 시안: S-11a·b·c와 같은 한 화면 입력(FormScreen 머리 ‹ + 제목 “출생연도 입력/수정”, 묶음 “출생연도” + 연도 한 줄 +
// 도움말 “또래 가구와 자산을 비교할 때 사용해요”). 처음 입력할 때는 칸을 비워 두고 **직접 골라야** ‘저장하기’가 켜진다
// (예전 2026-11-13 ‘올해 − 30이 골라진 채 바로 저장’을 되돌림). 수정할 때는 저장된 연도가 보이고 바꾼 게 없으면 꺼짐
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
  const ok = y !== null && y !== saved;
  const save = async () => {
    if (!ok || y === null || saving) return;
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
        primary={{ label: copy.save, disabled: !ok, loading: saving }}
        onSubmit={() => void save()}
      >
        <FormSection title={copy.birthYearRow}>
          <YearField
            label={copy.birthYearRow}
            value={y}
            onChange={setB}
            minYear={range.min}
            maxYear={range.max}
            // 시트가 열릴 때 가운데로 올 해(고른 게 없으면 올해 − 30 근처). 값이 아니라 스크롤 위치일 뿐이다
            initial={saved ?? range.max - 12}
          />
          <p className="hg-help">{copy.birthYearHelp}</p>
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
