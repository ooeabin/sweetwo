import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { mockOnboarding, seed } from './mocks';

// 지출 칩 그림 53장(2026-12-14, docs/design/assets/Illustrations.md ‘나중 과제’ 12번, core `SPEND_ART`):
// W-01e 지출 추가 1단계 이름 칩 안 20px(`hg-chip__art`, W-11 저축·투자 칩과 같은 자리). 장식이라 alt 빈 값.
// 검은 물건 6장만 다크 전용 파일(`{키}-dark`)이 있어 다크에서는 그 파일이 보임.

const NOW = new Date('2026-10-07T10:00:00+09:00');
const TABS: [string, [string, string][]][] = [
  [
    '생활비',
    [
      ['식비', 'spend-food'],
      ['외식', 'spend-eat-out'],
      ['카페', 'spend-cafe'],
      ['생활용품', 'spend-household'],
      ['의류', 'spend-clothes'],
      ['화장품', 'spend-cosmetics'],
      ['미용', 'spend-beauty'],
      ['병원비', 'spend-hospital'],
      ['자기계발', 'spend-self-dev'],
      ['운동', 'spend-exercise'],
      ['데이트 비용', 'spend-date'],
      ['배달', 'spend-delivery'],
      ['간식', 'spend-snack'],
      ['술', 'spend-drink'],
      ['약국', 'spend-pharmacy'],
      ['세탁', 'spend-laundry'],
      ['휴대폰 요금', 'spend-phone'],
      ['인터넷', 'spend-internet'],
      ['TV', 'spend-tv'],
      ['OTT 구독', 'spend-ott'],
      ['앱 구독', 'spend-app-sub'],
      ['렌탈', 'spend-rental'],
    ],
  ],
  [
    '주거',
    [
      ['월세', 'spend-rent'],
      ['관리비', 'spend-maintenance'],
      ['공과금', 'spend-utility'],
      ['전세 대출 이자', 'spend-jeonse-interest'],
      ['주택담보대출 상환', 'spend-mortgage'],
      ['전기요금', 'spend-electric'],
      ['가스비', 'spend-gas'],
      ['수도요금', 'spend-water'],
    ],
  ],
  [
    '교통',
    [
      ['대중교통비', 'spend-transit'],
      ['주유비', 'spend-fuel'],
      ['주차비', 'spend-parking'],
      ['자동차 보험', 'spend-car-insurance'],
      ['자동차 할부', 'spend-car-loan'],
      ['택시', 'spend-taxi'],
      ['통행료', 'spend-toll'],
      ['자동차세', 'spend-car-tax'],
      ['정비', 'spend-car-repair'],
    ],
  ],
  [
    '가족',
    [
      ['부모님 용돈', 'spend-parents'],
      ['자녀 교육비', 'spend-child-edu'],
      ['육아용품', 'spend-baby-goods'],
      ['반려동물', 'spend-pet'],
      ['경조사비', 'spend-family-event'],
      ['학원비', 'spend-academy'],
      ['돌봄', 'spend-care'],
      ['산후조리', 'spend-postpartum'],
    ],
  ],
  [
    '금융',
    [
      ['보험료', 'spend-insurance'],
      ['신용대출 상환', 'spend-credit-loan'],
      ['학자금 상환', 'spend-student-loan'],
      ['세금', 'spend-tax'],
      ['카드 할부', 'spend-card-installment'],
      ['이자', 'spend-interest'],
    ],
  ],
];
/** 다크 바탕에서 묻혀 어두운 픽셀만 밝힌 다크 전용 파일이 있는 그림 */
const DARK = new Set([
  'spend-exercise',
  'spend-maintenance',
  'spend-car-insurance',
  'spend-car-loan',
  'spend-car-tax',
  'spend-student-loan',
]);

const isDark = (page: Page) =>
  page.evaluate(() => document.documentElement.getAttribute('data-theme') === 'dark');

test('W-01e 1단계: 지출 칩 53개 모두 칩 안 20px 그림, 다크 전용 파일, 칩 높이 그대로, axe', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 이미 있는 이름은 칩에서 빠지므로 지출 줄을 비워 53개가 모두 보이게
  for (const sp of db.splits) sp.split_line = sp.split_line.filter((l) => l.kind === 'saving');
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await expect(page.getByRole('heading', { name: '지출 추가', level: 1 })).toBeVisible();
  const dark = await isDark(page);
  const group = page.getByRole('group', { name: '지출 이름' });
  for (const [tab, chips] of TABS) {
    await group.getByRole('tab', { name: tab, exact: true }).click();
    // 2026-12-28: 칩 줄 맨 끝 ‘+ 직접 정하기’는 제 줄(hg-chipgroups__last)이라 세지 않는다
    await expect(
      group.locator('.hg-form__chips:not(.hg-chipgroups__last) .hg-chip'),
    ).toHaveCount(chips.length);
    for (const [name, key] of chips) {
      const chip = group.getByRole('button', { name, exact: true });
      const slot = chip.locator('.hg-chip__art');
      await expect(slot).toBeVisible();
      const r = await slot.boundingBox();
      expect(Math.round(r?.width ?? 0)).toBe(20);
      expect(Math.round(r?.height ?? 0)).toBe(20);
      // 다크 전용 파일이 없으면 자리 자체가 img, 있으면 hg-illu 틀 안 두 장 중 보이는 한 장
      const self = (await slot.evaluate((el) => el.tagName)) === 'IMG';
      expect(self).toBe(!DARK.has(key));
      const img = self ? slot : slot.locator('img:visible');
      await expect(img).toHaveCount(1);
      const src = (await img.getAttribute('src')) ?? '';
      expect(src).toContain(key);
      expect(src.includes(`${key}-dark`)).toBe(dark && DARK.has(key));
      expect(await img.getAttribute('alt')).toBe('');
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
        .toBeGreaterThan(0);
      // 그림은 이름 왼쪽
      const box = await chip.boundingBox();
      expect((r?.x ?? 0) - (box?.x ?? 0)).toBeLessThan((box?.width ?? 0) / 2);
    }
  }
  // 칩 높이는 그림이 들어와도 작은 칩 그대로(보이는 32, 터치 좁은 창은 누르는 칸 44)
  const h0 = (await group.locator('.hg-chip').first().boundingBox())?.height ?? 0;
  expect([32, 44]).toContain(Math.round(h0));
  const res = await runAxe(page);
  expect(
    res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
});
