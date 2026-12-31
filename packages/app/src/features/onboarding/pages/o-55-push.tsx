import { amountBand, leftover } from '@sweetwo/core';
import { Illustration, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useState } from 'react';
import { track } from '../../../shared/analytics';
import { askPush, markPushAsked, markPushLater } from '../../../shared/push-ask';
import { afterSetupPath } from '../../auth';
import { useShownPayday } from '../../salary';
import { copy } from '../copy';
import { useSplits } from '../data';
import { firstPayday } from '../first-payday';
import { secondsSinceStart, useStep } from '../step';

/** 시작한 사람 기본으로 켜지는 알림 종류(18 P-11 표, 14 v2.2). 시작한 사람은 따로 고르지 않음(S-14에서) */
const STARTER_KINDS = ['care', 'payday', 'shared_change', 'progress_news'];

// O-55 알림 허용(17 v2.2, 2026-11-13 새). 96px 그림 자리 + 날짜 있음 “10월 23일 아침에 수입일을 알려 드릴까요?”
// (2026-12-31 사용자 확정 시안, 날짜 = 실제로 알려 줄 앞당긴 날. 앞당겼을 때만 도움말 “25일이 일요일이라 앞당겨 알려 드려요.”)
// 날짜 없음·월급 없음 “파트너 소식과 금융 일정을 알려 드릴까요?”(2026-12-29 경조사 알림 없앰, 보조 줄도 뺌) / 예전: “경조사와 금융 일정 일주일 전에 알려 드릴까요?”.
// 2026-12-10 사용자 결정으로 O-60 준비 끝을 없애 **여기가 온보딩의 마지막 화면**이다: ‘알림 받기’(OS 허용 창, 결과와
// 상관없이)도 ‘나중에 할게요’(홈 띠 10번으로 1회 다시 물음)도 온보딩을 마치고 A-06(권장, 건너뛸 수 있음) →
// 합류 대기 O-70으로 간다. 완료 분석 이벤트(onboarding_completed)도 여기서 보낸다
export function O55Push() {
  const s = useStep('o-55');
  // 첫 월급날도 앞당긴 날(07 1장, 확인 목록이 생기는 날과 같게)
  const shownPayday = useShownPayday();
  const splits = useSplits();
  const [busy, setBusy] = useState(false);
  if (!s.ready)
    return <QuestionSkeleton chapter={s.chapter} onBack={s.onBack ?? null} fields={0} />;
  const first = firstPayday(s.state.me, new Date(), shownPayday);
  const title = first ? copy.pushPayday(first.label) : copy.pushNoDate;
  // 실제로 앞당겼을 때만 도움말(2026-12-31): “25일이 일요일이라 앞당겨 알려 드려요.”
  const help = first?.shifted
    ? copy.pushShifted(first.shifted.from, first.shifted.reason)
    : undefined;
  // 온보딩 완료 이벤트(32 4-3). 예전에는 O-60에서 보냈다
  const completed = () => {
    const income = s.state.me?.monthly_income ?? 0;
    const mine = splits.data?.find((x) => x.owner_user_id === null);
    const total = income + (s.state.partner?.monthly_income ?? 0);
    const left = leftover(total, mine?.split_line ?? []);
    track('onboarding_completed', {
      duration_sec: secondsSinceStart(),
      income_band: income > 0 ? amountBand(income) : 'none',
      split_left_band: left < 0 ? 'short' : amountBand(left),
      no_income: income === 0,
    });
  };
  const finish = (before: () => Promise<unknown>) =>
    void s.finish(before, completed, () => afterSetupPath());
  const allow = () =>
    finish(async () => {
      if (busy) return;
      setBusy(true);
      track('push_permission_asked', { screen_id: 'O-55' });
      const result = await askPush();
      track('push_permission_answered', {
        screen_id: 'O-55',
        result,
        kinds_on: result === 'granted' ? STARTER_KINDS : [],
      });
      setBusy(false);
    });
  const later = () =>
    finish(async () => {
      markPushAsked();
      markPushLater();
      track('push_permission_answered', { screen_id: 'O-55', result: 'later', kinds_on: [] });
    });
  return (
    <QuestionLayout
      chapter={s.chapter}
      onBack={s.onBack}
      hero={<Illustration name="status-push" className="hg-auth__art" />}
      title={title}
      help={help}
      center
      primary={{ label: copy.pushAllow, loading: s.saving || busy }}
      onSubmit={allow}
      later={{ label: copy.later, onClick: later }}
    />
  );
}
