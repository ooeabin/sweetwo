import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fillAmount, foldAmount, pickName } from './form';
import { mockOnboarding, seed } from './mocks';

// W-11 저축·투자 추가(2026-11-23 FormScreen + 2026-12-02 스테퍼): 필수 비활성, 주제 탭·칩, ‘직접 정하기’ 이름 시트, 칩 미리 고름
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};

test('필수가 비면 추가하기 비활성, 1만 원 단위, 직접 정하기는 이름 칸, 요약 문장', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-11-26: 월급을 넘는 매달 금액은 입력에서 막힘(06 3-3). 시드는 미계획 0원이라 월급을 늘려 둠
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await page.goto('/salary/items/new');
  const add = page.getByRole('button', { name: '추가하기' });
  // 2026-12-02 스테퍼 1단계: 고르면 바로 넘어가니 주 버튼 자체가 없음
  await expect(add).toHaveCount(0);
  // 이름 칸은 1단계에 없고 ‘직접 정하기’ 시트가 받음
  await expect(page.getByLabel('항목 이름', { exact: true })).toHaveCount(0);
  await pickName(page, '운동');
  await expect(add).toBeDisabled(); // 금액이 아직
  await fillAmount(page, '매달 얼마씩?', 15000);
  await expect(page.getByText('1만 원 단위로 넣어 주세요')).toBeVisible();
  await expect(add).toBeDisabled();
  await fillAmount(page, '매달 얼마씩?', 10000);
  await expect(add).toBeEnabled();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    '운동에 매달 10,000원씩 모을까요?',
  );
  // 금액 자리만 오렌지(accent), 이름 자리는 ink
  const val = page.locator('.hg-form__val');
  await expect(val).toHaveText('10,000원');
  await axe(page);
});

// 2026-12-02 자동 줄을 없애며 지움: ‘자동으로 나가요 → 나가는 날…’ 테스트는 전제(자동 줄)가 사라짐

test('진입점(2026-11-27 A안): 빈 묶음은 ‘+ 저축·투자 추가’ 한 줄 → W-11a 이름 칩이 이름을 고르고, 직접 정하기는 이름 칸', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.goals.length = 0;
  const sp = db.splits[0];
  if (sp) sp.split_line = [];
  await page.goto('/salary/plan');
  // W-01 화면에는 이름 칩이 없음
  await expect(page.getByRole('button', { name: '비상금', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/new\?from=split$/);
  const chips = page.getByRole('group', { name: '이름 고르기' });
  await chips.getByRole('button', { name: '비상금', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    '비상금에 매달 얼마씩 모을까요?',
  );
  // 2026-12-02: 2단계에는 이름 칸이 없고, 쌓인 답 줄로 1단계에 돌아가 ‘직접 정하기’ 시트에서 이름을 넣음
  await expect(page.getByLabel('항목 이름', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '무엇을 모아요? 비상금' }).click();
  await page.getByRole('button', { name: '직접 정하기', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: '무엇을 모아요?' });
  await expect(sheet.getByLabel('항목 이름', { exact: true })).toHaveValue('');
  // 비슷한 이름을 치면 이미 있는 칩을 알려 줌(같은 뜻을 다른 이름으로 또 만들지 않게)
  await sheet.getByLabel('항목 이름', { exact: true }).fill('비상금 통장');
  await expect(sheet.getByText('비슷한 이름')).toBeVisible();
  await sheet.getByRole('button', { name: '비상금', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    '비상금에 매달 얼마씩 모을까요?',
  );
});

test('선택 항목 접힌 줄: 목표 금액을 정하면 기한 줄이 생기고 지우면 사라짐', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary/items/new');
  await pickName(page, '여행', true);
  await foldAmount(page, '목표 금액', 3000000);
  await expect(page.getByRole('button', { name: /^목표 금액,/ })).toContainText('3,000,000원');
  await expect(page.getByRole('button', { name: /^기한,/ })).toBeVisible();
  await page.getByRole('button', { name: /^목표 금액,/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '목표 금액 지우기' }).click();
  await expect(page.getByRole('button', { name: /^목표 금액,/ })).toContainText('정하기');
  await expect(page.getByRole('button', { name: /^기한,/ })).toHaveCount(0);
});

test('주제 탭 + 이름 칩(2026-12-02): 추천 일곱 + 주제 탭 다섯, 결혼 묶음은 결혼 준비 중에만, 칩 이름은 한 가지만', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.goals.length = 0;
  Object.assign(db.space ?? {}, { marriage_status: 'married' });
  await page.goto('/salary/items/new');
  const chips = page.getByRole('group', { name: '이름 고르기' });
  const topics = page.getByRole('tablist', { name: '주제' });
  // 결혼했어요: ‘결혼’ 탭 없음(이미 결혼한 사람에게 결혼식 비용을 모으라고 하지 않음)
  await expect(topics.getByRole('tab')).toHaveText(['추천', '재테크', '생활', '집', '가족', '취미']);
  for (const n of ['내 집 마련', '여행', '비상금', '차', '육아', '노후', '적금'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '직접 정하기' })).toBeVisible();
  // 주제 탭을 누르면 그 주제 칩만
  await expect(chips.getByRole('button', { name: '주택청약', exact: true })).toHaveCount(0);
  await topics.getByRole('tab', { name: '집' }).click();
  for (const n of ['신혼집', '가전', '가구', '주택청약', '전세금', '인테리어'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toBeVisible();
  // ‘A·B’ 묶음 이름 칩 없음
  await expect(chips.getByRole('button', { name: /·/ })).toHaveCount(0);
  await chips.getByRole('button', { name: '주택청약', exact: true }).click();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    '주택청약에 매달 얼마씩 모을까요?',
  );
  await axe(page);

  // 연애 중: ‘결혼’ 탭과 ‘신혼집’ 칩은 없음(추천의 ‘결혼 비용’은 예외 그대로)
  Object.assign(db.space ?? {}, { marriage_status: 'dating' });
  await page.goto('/salary/items/new');
  // 이어 쓰는 이름(주택청약)이 있으면 그 칩이 있는 주제 탭부터 열리고 칩도 고른 상태
  await expect(topics.getByRole('tab', { name: '집' })).toHaveAttribute('aria-selected', 'true');
  await expect(chips.getByRole('button', { name: '주택청약', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(chips.getByRole('button', { name: '신혼집', exact: true })).toHaveCount(0);
  await expect(topics.getByRole('tab', { name: '결혼' })).toHaveCount(0);
  await topics.getByRole('tab', { name: '추천' }).click();
  await expect(chips.getByRole('button', { name: '결혼 비용', exact: true })).toBeVisible();

  // 결혼 준비 중: ‘결혼’ 탭이 맨 뒤에 생기고 스드메까지 하나씩
  Object.assign(db.space ?? {}, { marriage_status: 'engaged' });
  await page.goto('/salary/items/new');
  await topics.getByRole('tab', { name: '결혼' }).click();
  for (const n of ['예식장', '스튜디오', '드레스', '메이크업', '예물', '예단'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toBeVisible();
});
