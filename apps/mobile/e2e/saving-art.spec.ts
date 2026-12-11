import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, seed } from './mocks';

// 저축·투자 그림 7장(2026-12-11, docs/design/assets/Illustrations.md ‘나중 과제’ 11번, core `SAVING_ART`):
// 종류 칩 6개마다 하나 + 직접 정한 이름 공통 `saving-custom`. 쓰는 곳은 홈 H-10 칸 왼쪽 40px, W-11 1단계 칩 안 20px,
// W-12b 선택지 문구 앞 36px. 장식이라 alt 빈 값. 남색 통장(`saving-custom`)만 다크 전용 파일이 있어 다크에서는 그 파일이 보임.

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
const isDark = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark');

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
  const chips = page.locator('.hg-form__chips .hg-chip');
  await expect(chips).toHaveCount(6);
  for (const [name, key] of KINDS) {
    const chip = page.getByRole('button', { name, exact: true });
    const src = await expectArt(chip.locator('.hg-chip__art'), key, 20);
    // 남색 우산(연금)은 다크에서 묻혀 밝힌 다크 전용 파일(Illustrations 11번)
    if (key === 'saving-pension')
      expect(src.includes('saving-pension-dark')).toBe(await isDark(page));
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

/** 저축·투자 4개(직접 정한 이름 하나 포함). 대표 칸(목표 금액에 가장 가까운 것)은 직접 정한 ‘여행 자금’ */
function savings(db: MemDb) {
  const base = db.goals[0] ?? {};
  db.goals.length = 0;
  const goal = (id: string, name: string, priority: number, target: number | null) => ({
    ...base,
    id,
    name,
    priority,
    target_amount: target,
    deadline: null,
    start_saved: 0,
  });
  db.goals.push(
    goal('goal-e', '여행 자금', 0, 1_000_000),
    goal('goal-h', '적금', 1, 50_000_000),
    goal('goal-g', '금', 2, 80_000_000),
    goal('goal-p', '연금', 3, null),
  );
}

test('H-10: 칸마다 그 저축·투자 그림 40px, 직접 정한 이름은 공통 통장(다크는 다크 파일), axe', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  savings(db);
  await page.goto('/');
  const slides = page.locator('.hg-together__slide');
  await expect(slides.first()).toBeVisible();
  const n = await slides.count();
  expect(n).toBeGreaterThanOrEqual(3);
  const want: Record<string, string> = {
    '여행 자금': 'saving-custom',
    적금: 'saving-installment',
    금: 'saving-gold',
    연금: 'saving-pension',
  };
  const first = slides.first();
  await expect(first.locator('.hg-together__name')).toHaveText('여행 자금');
  const src = await expectArt(first.locator('.hg-together__art'), 'saving-custom', 40);
  // 남색 통장은 다크에서 묻혀 밝힌 다크 전용 파일(Illustrations 11번)
  expect(src.includes('saving-custom-dark')).toBe(await isDark(page));
  for (let i = 0; i < n; i++) {
    const s = slides.nth(i);
    const name = (await s.locator('.hg-together__name').textContent())?.trim() ?? '';
    const key = want[name];
    expect(key, name).toBeTruthy();
    // 넘김 칸은 화면 밖이라 보이는지 대신 키만(다크 전용 파일이 있으면 hg-illu 틀 안 첫 장)
    const art = s.locator('.hg-together__art');
    const self = (await art.evaluate((el) => el.tagName)) === 'IMG';
    const img = self ? art : art.locator('img').first();
    expect(await img.getAttribute('src')).toContain(key ?? '');
  }
  await axe(page);
});

test('W-12b: 종류 칩은 같은 그림, ‘직접 정할게요’는 공통 통장, 기한 새로 정하기는 그림 없음(36px), axe', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 기한이 지났는데 다 못 모은 저금 → W-12b 맨 위 ‘기한 새로 정하기’
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  Object.assign(home, { deadline: '2026-08-01' });
  await page.goto('/salary/items/goal-h/next');
  await expect(page.getByRole('heading', { name: '다음엔 뭘 같이 모을까요?' })).toBeVisible();
  for (const [name, key] of KINDS)
    await expectArt(
      page.getByRole('radio', { name, exact: true }).locator('.hg-option__icon'),
      key,
      36,
    );
  const custom = page.getByRole('radio', { name: '직접 정할게요' }).locator('.hg-option__icon');
  const src = await expectArt(custom, 'saving-custom', 36);
  expect(src.includes('saving-custom-dark')).toBe(await isDark(page));
  await expect(
    page.getByRole('radio', { name: /기한을 새로 정할게요/ }).locator('.hg-option__icon'),
  ).toHaveCount(0);
  await axe(page);
});
