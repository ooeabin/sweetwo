import { relationDateError, relationDatePatch, relationDateRange, todayKst } from '@sweetwo/core';
import { DateField, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useState } from 'react';
import { copy } from '../copy';
import { saveSpace } from '../data';
import { passed } from '../flow';
import { useStep } from '../step';

// O-12 연애를 시작한 날(Q1, 16, 2026-11-30 사용자 결정·수정). O-11 다음, 모든 사이에서 꼭 입력(건너뛰기 없음,
// 날짜를 고르기 전에는 ‘다음’ 막힘), 오늘까지. 홈 머리 D-day(D+n)와 캘린더 ‘연애를 시작한 날’(서버 자동)의 기준.
// 한 화면 한 질문(단계형 QuestionLayout 규칙): 결혼했어요·준비 중이면 이어서 O-12b(결혼한 날·결혼식)
export function O12RelationDate() {
  const s = useStep('o-12');
  const [date, setDate] = useState<string | null | undefined>(undefined);
  if (!s.ready) return <QuestionSkeleton chapter={s.chapter} onBack={s.onBack ?? null} />;
  const today = todayKst();
  const saved = passed('o-12', s.state.me?.onboarding_step)
    ? (s.state.space?.dating_start_date ?? null)
    : null;
  const value = date === undefined ? saved : date;
  const range = relationDateRange('dating_start', today);
  const err = value ? relationDateError('dating_start', value, today) : null;
  const title = copy.relationDateQ.dating_start;
  return (
    <QuestionLayout
      chapter={s.chapter}
      title={title}
      onBack={s.onBack}
      primary={{ label: copy.next, disabled: !value || !!err, loading: s.saving }}
      onSubmit={() =>
        value && !err && void s.done(() => saveSpace(relationDatePatch('dating_start', value)))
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
      {err && (
        <p className="hg-help is-error" role="alert">
          {copy.pastOnly}
        </p>
      )}
    </QuestionLayout>
  );
}
