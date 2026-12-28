import { test, expect, type Locator, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fillAmount } from './form';
import { mockOnboarding, seed, type MemDb } from './mocks';
import { planSaveNow } from './plan-menu';

// 직접 정하기 아이콘(2026-12-18 사용자 결정, docs/spec/20 W-11·W-01e·W-01d, ui IconPick):
// 이름 시트 이름 칸 아래 4칸 × 3줄 아이콘 고르기(라디오 그룹), 기본값 ‘그 밖’(풍선), 이름 키워드로 미리 고름,
// 한 번 직접 바꾸면 이름을 고쳐도 덮어쓰지 않음, 고른 아이콘이 W-01 줄·W-02 확인 줄에 보임
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

/** 찬우(나) + 예빈(파트너) 연결된 두 사람 */
async function open(page: Page): Promise<MemDb> {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, { monthly_income: 5_000_000 });
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
    joint_cycle_day: 25,
  });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 3_000_000,
    payday: 10,
    payday_last: false,
    allowance: 0,
  };
  return db;
}

const checked = (g: Locator) => g.getByRole('radio', { checked: true });
const srcOf = async (l: Locator) => {
  const img = (await l.evaluate((el) => el.tagName)) === 'IMG' ? l : l.locator('img:visible');
  return (await img.getAttribute('src')) ?? '';
};

test('W-11 직접 정하기: 아이콘 12개, 기본 그 밖, 이름으로 미리 고름, 직접 바꾸면 그대로, 키보드, 저장', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '+ 직접 정하기', exact: true }).click();
  const dlg = page.getByRole('dialog');
  const group = dlg.getByRole('radiogroup', { name: '아이콘' });
  await expect(group.getByRole('radio')).toHaveCount(12);
  // 저축·투자 세트: 전용 4개(결혼·비상금·내 집·목표)는 있고 지출 전용(쇼핑)은 없음, 수단 칩(적금)도 없음
  for (const n of ['결혼', '비상금', '내 집', '목표', '여행', '그 밖'])
    await expect(group.getByRole('radio', { name: n, exact: true })).toHaveCount(1);
  await expect(group.getByRole('radio', { name: '쇼핑' })).toHaveCount(0);
  await expect(group.getByRole('radio', { name: '적금' })).toHaveCount(0);
  // 기본값 = 그 밖(2026-12-28부터 **맨 앞 칸**), 하나만 고른 상태
  await expect(checked(group)).toHaveCount(1);
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  // 2026-12-28 사용자 결정 “인풋 입력하면 자동으로 아이콘 바뀌는 거 없애자”: 이름을 쳐도 그대로 ‘그 밖’
  const name = dlg.getByLabel('항목 이름', { exact: true });
  await name.fill('제주도');
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  await name.fill('결혼 자금');
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  // 칸 44px 이상(고른 칸은 옅은 오렌지 판 + 오렌지 테두리. 체크 배지는 2026-12-28에 없앰)
  const box = await checked(group).boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect(group.locator('.hg-iconpick__check')).toHaveCount(0);
  await axe(page);
  // 사람이 고른 칸은 이름을 고쳐도 그대로
  await group.getByRole('radio', { name: '목표', exact: true }).click();
  await name.fill('제주도 여행');
  await expect(checked(group)).toHaveAccessibleName('목표');
  // 키보드: 고른 칸에만 Tab이 멈추고 방향키로 옮기며 고름
  await checked(group).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(checked(group)).toHaveAccessibleName('내 집');
  await expect(checked(group)).toBeFocused();
  await page.keyboard.press('End');
  await expect(checked(group)).toHaveAccessibleName('목표');
  await page.keyboard.press('ArrowRight'); // 끝에서 처음으로(기본값 ‘그 밖’이 첫 칸)
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  await page.keyboard.press('ArrowRight');
  await expect(checked(group)).toHaveAccessibleName('여행');
  await dlg.getByRole('button', { name: '다음' }).click();
  await expect(dlg).toHaveCount(0);
  // 2단계 질문 줄 앞에 고른 아이콘
  expect(await srcOf(page.locator('.hg-form__qart'))).toContain('pick-travel');
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan\//);
  expect(db.goals.find((g) => g.name === '제주도 여행')?.art).toBe('pick-travel');
  // W-01 줄 그림도 고른 아이콘
  const row = page.locator('.hg-receipt__rows li', { hasText: '제주도 여행' });
  expect(await srcOf(row.locator('.hg-receipt__art'))).toContain('pick-travel');
});

test('W-01e 직접 정하기(찬우) → W-01 줄·W-02 확인 줄, 예빈이 바꾼 아이콘도 보임, W-01d 이름 고치기', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await page.getByRole('button', { name: '+ 직접 정하기', exact: true }).click();
  const dlg = page.getByRole('dialog');
  const group = dlg.getByRole('radiogroup', { name: '아이콘' });
  await expect(group.getByRole('radio')).toHaveCount(12);
  // 지출 세트: 쇼핑·게임·기부·그 밖 생활은 있고 결혼(저축·투자 전용)은 없음
  await expect(group.getByRole('radio', { name: '쇼핑', exact: true })).toHaveCount(1);
  await expect(group.getByRole('radio', { name: '결혼' })).toHaveCount(0);
  // 2026-12-28 ‘자동으로 아이콘 바뀌는 거 없애자’: 이름을 쳐도 기본값 그대로
  await dlg.getByLabel('항목 이름', { exact: true }).fill('동호회');
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  await dlg.getByLabel('항목 이름', { exact: true }).fill('결혼식 축의금');
  await expect(checked(group)).toHaveAccessibleName('그 밖');
  await group.getByRole('radio', { name: '기부', exact: true }).click();
  await dlg.getByRole('button', { name: '다음' }).click();
  await fillAmount(page, '매달 얼마씩?', 50000);
  await page.getByRole('button', { name: '추가하기' }).click();
  const row = page.locator('.hg-receipt__rows li', { hasText: '결혼식 축의금' });
  expect(await srcOf(row.locator('.hg-receipt__art'))).toContain('pick-donation');
  await planSaveNow(page);
  const line = db.splits[0]?.split_line.find((l) => l.name === '결혼식 축의금');
  expect(line?.art).toBe('pick-donation');

  // 예빈이 같은 줄 아이콘을 바꿈(서버 값이 바뀌어 들어옴) → 다시 받으면 찬우 화면도 바뀜
  if (line) line.art = 'pick-gathering';
  await page.reload();
  expect(
    await srcOf(
      page
        .locator('.hg-receipt__rows li', { hasText: '결혼식 축의금' })
        .locator('.hg-receipt__art'),
    ),
  ).toContain('pick-gathering');

  // W-01d 이름 고치기 시트: 저장된 아이콘이 고른 상태로 열리고, 바꾸면 ‘확인’으로 초안에 담겨 저장됨
  await page.goto(`/salary/lines/${line?.id ?? ''}`);
  await page.getByRole('button', { name: /항목 이름/ }).click();
  const g2 = page.getByRole('dialog').getByRole('radiogroup', { name: '아이콘' });
  await expect(checked(g2)).toHaveAccessibleName('모임·가족');
  await g2.getByRole('radio', { name: '쇼핑', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  // 머리 제목은 이름처럼 저장된 값 그대로(‘확인’ 전), 담고 돌아가면 W-01 줄이 바뀜
  expect(await srcOf(page.locator('.hg-nameart__art'))).toContain('pick-gathering');
  await page.getByRole('button', { name: '확인', exact: true }).click();
  expect(
    await srcOf(
      page
        .locator('.hg-receipt__rows li', { hasText: '결혼식 축의금' })
        .locator('.hg-receipt__art'),
    ),
  ).toContain('pick-shopping');
  await planSaveNow(page);
  expect(db.splits[0]?.split_line.find((l) => l.name === '결혼식 축의금')?.art).toBe(
    'pick-shopping',
  );

  // W-02 확인 줄도 템플릿 줄의 아이콘을 씀(저장한 줄이 이번 달 확인 목록에 들어옴)
  await page.goto('/salary');
  const art = page.locator('.hg-checkline__art').first();
  await expect(art).toBeVisible();
  expect(await srcOf(art)).toContain('pick-shopping');
  await axe(page);
});
