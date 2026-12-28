import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { mockOnboarding, seed } from './mocks';

// 저축·투자 그림 7장(2026-12-11, docs/design/assets/Illustrations.md ‘나중 과제’ 11번, core `SAVING_ART`):
// 종류 칩 6개마다 하나 + 직접 정한 이름 공통 `saving-custom`. 쓰는 곳은 W-11 1단계 칩 안 20px.
// 장식이라 alt 빈 값. 남색 통장(`saving-custom`)만 다크 전용 파일이 있어 다크에서는 그 파일이 보임.

const NOW = new Date('2026-10-07T10:00:00+09:00');
const KINDS: [string, string][] = [
  ['목돈', 'saving-lump'],
  ['적금', 'saving-installment'],
  ['투자', 'saving-invest'],
  ['주식', 'saving-stock'],
  ['금', 'saving-gold'],
  ['연금', 'saving-pension'],
];

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

/** 그 자리에 보이는 그림 한 장: 키가 맞고, alt 빈 값, 다 받았고, 크기가 size */
async function expectArt(slot: Locator, key: string, size: number) {
  await expect(slot).toBeVisible();
  const r = await slot.boundingBox();
  expect(Math.round(r?.width ?? 0)).toBe(size);
  expect(Math.round(r?.height ?? 0)).toBe(size);
  // 다크 전용 파일이 없으면 자리 자체가 img, 있으면 hg-illu 틀 안 두 장 중 보이는 한 장
  const self = (await slot.evaluate((el) => el.tagName)) === 'IMG';
  const img = self ? slot : slot.locator('img:visible');
  await expect(img).toHaveCount(1);
  const src = (await img.getAttribute('src')) ?? '';
  expect(src).toContain(key);
  expect(await img.getAttribute('alt')).toBe('');
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBeGreaterThan(0);
  return src;
}

test('W-11 1단계: 종류 칩 6개 모두 칩 안 20px 그림, 칩 높이 그대로, axe', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary/items/new');
  // 2026-12-28: 칩 줄 맨 끝 ‘+ 직접 정하기’(그림 없음)는 세지 않는다
  const chips = page.locator('.hg-form__chips .hg-chip:not(:last-child)');
  await expect(chips).toHaveCount(6);
  for (const [name, key] of KINDS) {
    const chip = page.getByRole('button', { name, exact: true });
    const src = await expectArt(chip.locator('.hg-chip__art'), key, 20);
    // 연금 우산은 라이트·다크 모두 같은 파란 파일(다크 전용 파일 없음, Illustrations 11번)
    if (key === 'saving-pension') expect(src.includes('saving-pension-dark')).toBe(false);
    // 그림은 이름 왼쪽
    const art = await chip.locator('.hg-chip__art').boundingBox();
    const box = await chip.boundingBox();
    expect((art?.x ?? 0) - (box?.x ?? 0)).toBeLessThan((box?.width ?? 0) / 2);
  }
  // 칩 높이는 그림이 들어와도 작은 칩 그대로(보이는 32, 터치 좁은 창은 누르는 칸 44)
  const h0 = (await chips.first().boundingBox())?.height ?? 0;
  expect([32, 44]).toContain(Math.round(h0));
  await axe(page);
});

// W-12b(다음 저축·투자 권유) 그림 검사는 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’로
// 그 화면과 함께 없앰. 같은 그림은 W-11 1단계 칩에서 그대로 본다
