import type { Page } from '@playwright/test';

/**
 * 움직임이 끝나기를 기다린다. 화면 전환(2026-12-08 `hg-screen--fwd`: ‹가 있는 화면이 옆에서 20px 밀려 들어옴)처럼
 * 들어오는 동안 요소 위치가 밀려 있어, 자리를 재는 테스트는 재기 전에 이걸 부른다.
 * 끝없이 도는 움직임(기다리는 편지봉투 `hg-waitletter` 등)은 끝나지 않으니 뺀다(axe.ts와 같은 규칙).
 */
export const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => null)),
    ),
  );
