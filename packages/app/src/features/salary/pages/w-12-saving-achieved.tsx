import { fetchGoalStory } from '@sweetwo/api';
import { celebrationStory, reachedTarget, savingArtKey, savingArtLargeKey } from '@sweetwo/core';
import { DoneMark, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { track } from '../../../shared/analytics';
import { money, useMask } from '../../../shared/mask';
import { hideToast } from '../../../shared/toast';
import { copy } from '../copy';
import { salaryPaths, savingPaths } from '../paths';
import { useSavingItems } from '../saving';
import { SavingQuestionError } from '../saving-parts';

// W-12 달성 축하(20): 달성한 저축·투자 항목의 그림(DoneMark, 2026-12-14 사용자 결정: 칩 그림과 같은 그림의 큰 파일
// `saving-*-lg`, 직접 정한 이름은 saving-custom-lg. 예전 고정 축하 그림 celebrate는 없앰) → 이름(2026-11-20 작은 오렌지 머리글 “다 모았어요”는 없앰) → 모은 금액
// → 함께 모은 달 문장 → “다음”(→ W-12a). 사람마다 한 번(AchieveWatch가 엶, 달성 알림도 고칠 수 있는 사람은 여기로).
// 화면 위 축하 배경(hg-celebrate-bg, 2026-11-12 D5). 이제 달성이 아니면(골랐거나 체크를 풀어 되돌아감) 저금 상세로.
// `?from=checklist`(W-02·W-05에서 닿음)면 W-12a 뒤 W-02로 돌아감(2026-11-12 S6-09)
export function W12SavingAchieved() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const from = params.get('from') === 'checklist' ? '?from=checklist' : '';
  const d = useSavingItems();
  const { masked } = useMask();
  const story = useQuery({ queryKey: ['goal_story', id], queryFn: () => fetchGoalStory(id) });
  const i = d.ready ? d.byId(id) : undefined;
  const months = story.data?.months ?? 0;
  useEffect(() => {
    if (i && story.isSuccess) track('saving_item_achieved', { months_taken: months });
  }, [i?.goal.id, story.isSuccess, months]); // eslint-disable-line react-hooks/exhaustive-deps
  // 못 불러오면 오류 + 다시 시도(2026-11-12 S7-04)
  if ((!d.ready && d.failed) || (story.isError && !story.data))
    return (
      <SavingQuestionError
        onBack={() => nav(savingPaths.item(id), { replace: true })}
        onRetry={() => {
          if (!d.ready) d.retry();
          if (!story.data) void story.refetch();
        }}
      />
    );
  if (!d.ready || story.isLoading) return <QuestionSkeleton />;
  if (!i) return <Navigate to={salaryPaths.checklist} replace />;
  if (i.state !== 'achieved' && !reachedTarget(i.goal, i.saved))
    return <Navigate to={savingPaths.item(id)} replace />;
  // 두 사람이 모두 체크한 달(서버 goal_story)이 없으면 늘 “n개월 만에 모았어요”(2026-11-30 늘 공동)
  const s = celebrationStory(months, story.data?.together ?? 0, !d.joined);
  const line =
    s === null
      ? undefined
      : s.kind === 'all'
        ? copy.storyAll(s.months)
        : s.kind === 'some'
          ? copy.storySome(s.months, s.together)
          : copy.storySolo(s.months);
  return (
    <QuestionLayout
      center
      celebrate
      hero={<DoneMark art={savingArtLargeKey(savingArtKey(i.goal.name, copy.chipNames))} />}
      title={<span className="hg-celebrate__title">{i.goal.name}</span>}
      primary={{ label: copy.next }}
      onSubmit={() => {
        // 축하로 넘어올 때 건 1.5초 토스트 막기(AchieveWatch hideToast)를 풂: 곧바로 고른 W-12a Toast가 보이게
        hideToast();
        nav(i.canEdit ? `${savingPaths.after(id)}${from}` : savingPaths.item(id), {
          replace: true,
        });
      }}
    >
      <div className="hg-celebrate__body hg-celebrate__body--plain">
        <p className="hg-celebrate__value">{money(i.saved, masked)}</p>
        {line && <p className="hg-celebrate__story">{line}</p>}
      </div>
    </QuestionLayout>
  );
}
