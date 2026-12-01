import { fetchGoals, fetchMe, fetchPartner, resetOnboardingPlan, saveSplit } from '@sweetwo/api';
import { recommendedDraft } from '../salary';

/**
 * 온보딩 끝(O-32 다음, ‘지금은 월급이 없어요’, ADR 0005): 월급 계획을 추천값으로 만든다.
 * 사용자는 W-01에서 고친다. 2026-11-13 v2.2: 첫 확인 목록은 만들지 않음(소급 없음, 다음 월급날 0시에 서버가 만듦, 07 3-1).
 * 2026-11-10 QA 2구간 S2-01: 온보딩 중에는 늘 처음부터 다시 만듦(뒤로 가서 월급·월급날을 바꿔도 맞게).
 * 서버(onboarding_reset_plan)가 내 것과 공동 것을 지우고(체크한 기록이 있으면 그대로) 다시 저장.
 * 2026-11-08 ADR 0007: 비상금 기본 항목 없음. 저금 항목이 없으면 저금 줄 없이(남은 금액은 미계획 금액).
 * 2026-12-01 사용자 결정: 용돈 줄도 만들지 않음(온보딩 직후 월급 계획은 보통 줄 없음).
 * 줄 설정 기본값은 서버(06 3-1). 2026-11-30 ADR 0011: 같이 쓰는 통장·보내기 줄 없음
 */
export async function saveRecommendedSplit() {
  const [me, goals, partner] = await Promise.all([fetchMe(), fetchGoals(), fetchPartner()]);
  if (!me) return;
  await resetOnboardingPlan();
  // 월급 계획은 늘 둘이 하나(2026-11-30 ADR 0011): 공동 월급 계획(06 3-2)
  const lines = recommendedDraft(me, goals, { partner });
  await saveSplit(lines);
}
