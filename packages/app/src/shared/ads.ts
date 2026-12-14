/**
 * 보상형 광고 한 번(ADR 0006·0009, 비맞춤형 npa=1, 금융 카테고리는 AdMob 콘솔에서 차단).
 * 모바일 앱은 브리지로, 브라우저(개발·e2e)는 광고가 없어 'none'.
 *
 * 쓰는 곳은 둘뿐이다: 자산 순위 ‘새로 확인하기’(F-08)와
 * 2026-12-14 ADR 0014의 결산표 보기(W-02 → W-21). 둘 다 광고를 못 보면 그냥 다음 화면으로 간다
 * (결산표는 사용자가 이미 한 일을 보여 주는 화면이라 막지 않는다 — 사용자 결정 ‘건너뛰기 두자’).
 */
export type AdResult = 'rewarded' | 'closed' | 'failed' | 'none';

export async function watchAd(): Promise<AdResult> {
  const ads = typeof window !== 'undefined' ? window.sweetwo?.ads : undefined;
  if (!ads) return 'none';
  try {
    return await ads.rewarded();
  } catch {
    return 'failed';
  }
}
