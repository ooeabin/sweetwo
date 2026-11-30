import {
  relationDateAsk,
  relationDateError,
  relationDatePatch,
  relationDateRange,
  todayKst,
} from '@sweetwo/core';
import { Button, DateField, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from '../copy';
import { saveSpace } from '../data';
import { passed } from '../flow';
import { useStep } from '../step';

// O-12 두 사람 날짜(Q1, 16, 2026-11-30 사용자 결정, O-11 다음 한 화면). 묻는 날짜는 core relationDateAsk:
// 결혼했어요 “결혼한 날은 언제예요?”(오늘까지) / 결혼 준비 중이에요 “결혼식은 언제예요?”(내일부터) + ‘아직 안 정했어요’ →
// 같은 화면이 “연애를 시작한 날은 언제예요?”(오늘까지)로 바뀜 / 연애 중이에요 “연애를 시작한 날은 언제예요?”.
// ‘나중에 입력할게요’로 건너뜀(날짜를 비움). 저장은 묻는 날짜 하나만 남김(core relationDatePatch),
// 캘린더 결혼기념일·연애를 시작한 날은 서버가 자동으로 만듦(24 ‘자동으로 만드는 기념일’)
export function O12RelationDate() {
  const s = useStep('o-12');
  const [date, setDate] = useState<string | null | undefined>(undefined);
  const [undecided, setUndecided] = useState<boolean | null>(null);
  if (!s.ready) return <QuestionSkeleton chapter={s.chapter} onBack={s.onBack ?? null} />;
  const sp = s.state.space;
  const today = todayKst();
  const back = passed('o-12', s.state.me?.onboarding_step);
  // 지나간 뒤 돌아오면 저장한 값으로(준비 중인데 결혼식 없이 연애를 시작한 날만 있으면 미정 쪽)
  const savedUndecided =
    back && sp?.marriage_status === 'engaged' && !sp.wedding_date && !!sp.dating_start_date;
  const isUndecided = undecided ?? savedUndecided;
  const ask = relationDateAsk(sp?.marriage_status, isUndecided);
  const savedDate = !back
    ? null
    : ask === 'dating_start'
      ? (sp?.dating_start_date ?? null)
      : (sp?.wedding_date ?? null);
  const value = date === undefined ? savedDate : date;
  const range = relationDateRange(ask, today);
  const err = value ? relationDateError(ask, value, today) : null;
  const errText = err === 'future_only' ? copy.futureOnly : err ? copy.pastOnly : undefined;
  const title = copy.relationDateQ[ask];
  const save = (d: string | null) =>
    void s.done(() => saveSpace(relationDatePatch(ask, d)), undefined, {
      answer: d ? 'input' : 'none',
    });
  return (
    <QuestionLayout
      chapter={s.chapter}
      title={title}
      onBack={
        // 미정으로 바꾼 뒤 뒤로 = 결혼식 질문으로
        undecided
          ? () => {
              setUndecided(false);
              setDate(undefined);
            }
          : s.onBack
      }
      primary={{ label: copy.next, disabled: !value || !!err, loading: s.saving }}
      onSubmit={() => value && !err && save(value)}
      later={{ label: copy.relationDateLater, onClick: () => save(null) }}
    >
      <DateField
        key={ask}
        label={title}
        value={value}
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
        <Button
          variant="secondary"
          block
          onClick={() => {
            setUndecided(true);
            setDate(undefined);
          }}
        >
          {copy.weddingUndecided}
        </Button>
      )}
    </QuestionLayout>
  );
}
