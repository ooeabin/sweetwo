import {
  relationDateError,
  relationDatePatch,
  relationDateRange,
  relationWeddingAsk,
  todayKst,
} from '@sweetwo/core';
import { Button, DateField, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from '../copy';
import { saveSpace } from '../data';
import { passed } from '../flow';
import { useStep } from '../step';

// O-12b 결혼한 날·결혼식(Q1, 16, 2026-11-30 사용자 수정). O-12(연애를 시작한 날) 다음, 결혼했어요·준비 중일 때만.
// 결혼했어요 “결혼한 날은 언제예요?”(오늘까지, 글자 버튼 ‘나중에 입력할게요’) /
// 결혼 준비 중이에요 “결혼식은 언제예요?”(내일부터, 아래 보조 버튼 ‘아직 안 정했어요’ = 날짜 없이 다음).
// 받은 날짜는 캘린더 결혼기념일(결혼했어요, 서버 자동)로만 쓰고 홈 D-day에는 쓰지 않음
export function O12bWeddingDate() {
  const s = useStep('o-12b');
  const [date, setDate] = useState<string | null | undefined>(undefined);
  if (!s.ready) return <QuestionSkeleton chapter={s.chapter} onBack={s.onBack ?? null} />;
  const sp = s.state.space;
  const ask = relationWeddingAsk(sp?.marriage_status) ?? 'wedding_done';
  const today = todayKst();
  const saved = passed('o-12b', s.state.me?.onboarding_step) ? (sp?.wedding_date ?? null) : null;
  const value = date === undefined ? saved : date;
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
      onBack={s.onBack}
      primary={{ label: copy.next, disabled: !value || !!err, loading: s.saving }}
      onSubmit={() => value && !err && save(value)}
      later={
        ask === 'wedding_done'
          ? { label: copy.relationDateLater, onClick: () => save(null) }
          : undefined
      }
    >
      <DateField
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
        <Button variant="secondary" block onClick={() => save(null)} loading={s.saving}>
          {copy.weddingUndecided}
        </Button>
      )}
    </QuestionLayout>
  );
}
