import { qk, updateSpace } from '@sweetwo/api';
import {
  normalizeMarriage,
  relationDateError,
  relationDatePatch,
  relationDateRange,
  relationWeddingAsk,
  todayKst,
  type RelationDateAsk,
} from '@sweetwo/core';
import { Button, DateField, FormScreen, FormSection, QuestionSkeleton } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { useFlowExit } from '../../../shared/flow-exit';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11h 두 사람 날짜(O-12·O-12b와 같은 규칙, core relation-date). 2026-12-30 사용자 승인 시안으로 한 화면 입력(FormScreen):
// 머리 제목 + 섹션 제목(짧은 이름) + 날짜 한 줄(달력 시트, 시트 제목은 질문 그대로) + 아래 고정 ‘저장하기’.
// ?ask=dating = 연애를 시작한 날(오늘까지, 꼭 입력: 날짜를 고르기 전에는 저장 막힘).
// 그 밖 = 결혼 날짜: 결혼했어요 결혼한 날(오늘까지) / 결혼 준비 중 결혼식(내일부터, 보조 버튼 ‘아직 안 정했어요’ = 날짜 없이 저장).
// S-11g에서 사이를 바꿨으면 ?status=로 와서 사이와 날짜를 함께 저장하고, 결혼했어요는 ‘나중에 입력할게요’ = 날짜 없이 사이만.
// 저장된 날짜를 고칠 때는 날짜를 바꾸기 전까지 ‘저장하기’ 꺼짐. 바꾼 채 ‹로 떠나면 확인창(확인창 기준 ②).
// 저장 + Toast ‘저장했어요’(상대 알림은 서버), 캘린더 결혼기념일·연애를 시작한 날은 서버(sync_wedding_care, sync_dating_care)가 맞춤.
export function S11hWeddingDate() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  // 훅은 이른 return 앞에서만 부를 수 있어 저장된 사이와 견주지 않고 ?status= 유무로 봄
  // (바로 열렸을 때만 쓰는 값이고, 그 값은 S-11g에서 올 때만 붙음)
  const goBack = useBackOr(params.get('status') ? '/settings/me/marriage' : '/settings/me');
  // 저장하고 나갈 때는 흐름(S-11g → S-11h)만큼 되돌아간다(shared/flow-exit.ts)
  const exit = useFlowExit('/settings/me');
  const d = useSettingsData();
  const leaveAsk = useLeaveConfirm();
  const [date, setDate] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  if (d.loading || !d.space) return <QuestionSkeleton onBack={goBack} />;
  const sp = d.space;
  const param = params.get('status');
  const savedRel = normalizeMarriage(sp.marriage_status);
  const status = param === 'married' || param === 'engaged' ? param : savedRel;
  const changedStatus = status !== savedRel;
  const ask: RelationDateAsk =
    params.get('ask') === 'dating'
      ? 'dating_start'
      : (relationWeddingAsk(status) ?? 'dating_start');
  const savedDate = changedStatus
    ? null
    : ask === 'dating_start'
      ? sp.dating_start_date
      : sp.wedding_date;
  const dv = date === undefined ? savedDate : date;
  const dirty = dv !== savedDate;
  const today = todayKst();
  const range = relationDateRange(ask, today);
  const err = dv ? relationDateError(ask, dv, today) : null;
  const errText = err === 'future_only' ? copy.futureOnly : err ? copy.pastOnly : undefined;
  const question = copy.relationDateQ[ask];

  const save = async (v: string | null) => {
    if (saving) return;
    setSaving(true);
    try {
      await updateSpace({
        ...(changedStatus && status ? { marriage_status: status } : {}),
        ...relationDatePatch(ask, v),
      });
      await Promise.all([qk.space, qk.careDays].map((k) => qc.invalidateQueries({ queryKey: k })));
      // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장(되돌리기 Toast 없앰)
      toast(copy.saved);
      exit();
    } catch {
      toast(copy.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FormScreen
        title={copy.relationDateTitle[ask]}
        onBack={() => leaveAsk.tryLeave(dirty, goBack)}
        primary={{ label: copy.save, disabled: !dv || !!err || !dirty, loading: saving }}
        onSubmit={() => dv && !err && dirty && void save(dv)}
        later={
          ask === 'wedding_done' && changedStatus
            ? { label: copy.relationDateLater, onClick: () => void save(null), loading: saving }
            : undefined
        }
      >
        <FormSection title={copy.relationDateSection[ask]}>
          {/* 2026-11-24 날짜는 한 줄 + 달력 시트(DateField). 처음 넣는 날짜는 직접 골라야 저장 */}
          <DateField
            label={question}
            value={dv}
            today={today}
            initial={range.initial}
            minYear={Number(range.min.slice(0, 4))}
            maxYear={Number(range.max.slice(0, 4))}
            invalid={!!err}
            onChange={(v) => setDate(v)}
          />
          {errText && (
            <p className="hg-help is-error" role="alert">
              {errText}
            </p>
          )}
          {ask === 'wedding_planned' && (
            <Button variant="secondary" block loading={saving} onClick={() => void save(null)}>
              {copy.weddingUndecided}
            </Button>
          )}
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}
