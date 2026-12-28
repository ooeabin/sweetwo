import { test, expect, type Page } from '@playwright/test';
import { axe } from './axe';
import { fillAmount } from './form';
import { type MemDb, mockOnboarding, seed } from './mocks';
import { planAction, planSaveNow } from './plan-menu';

// 월급 템플릿(W-01t, 2026-12-03 ADR 0012): 여러 벌 + 이번 달 쓰는 템플릿 하나.
// 목록 → 열기, 새 템플릿(새로 시작 / 복사), 이름 바꾸기, 이번 달 쓰기, 지우기(2026-12-14부터 어떤 것이든), 확인 목록과의 관계
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, url = '/salary/plan', prep?: (db: MemDb) => void) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  prep?.(db);
  await page.goto(url);
  return db;
}

const row = (page: Page, name: string) => page.getByRole('button', { name: `${name} 열기` });

/**
 * 새 템플릿 만들기. 2026-12-15 사용자 결정 “새로 시작하기·복사하기 없애도 될 듯, 어차피 복사는 ⋯ 눌러서
 * 할 수 있으니까”: ‘+ 템플릿 추가’는 늘 빈 템플릿이고, 복사는 베낄 템플릿 줄의 ⋯ ‘복사해서 새 템플릿’ 한 길뿐
 */
async function addTemplate(page: Page, name: string, copyFrom?: string, useNow = false) {
  if (copyFrom) {
    await page.getByRole('button', { name: `${copyFrom} 더 보기` }).click();
    await page.getByRole('menuitem', { name: '복사해서 새 템플릿' }).click();
  } else {
    await page.getByRole('button', { name: '+ 템플릿 추가' }).click();
  }
  await expect(page.getByRole('dialog', { name: '새 템플릿' })).toBeVisible();
  // 이름 칸에는 기본값 ‘새 템플릿’이 들어가 있음(2026-12-03 사용자 결정)
  await expect(page.getByRole('textbox', { name: '템플릿 이름' })).toHaveValue('새 템플릿');
  // 시트에는 ‘새로 시작하기 / 복사하기’ 고르기가 없다(2026-12-15)
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('textbox', { name: '템플릿 이름' }).fill(name);
  await page.getByRole('button', { name: '만들기' }).click();
  // 2026-12-15 사용자 결정: 만든 직후 이번 달 템플릿으로 지정할지 한 번 묻는다
  const ask = page.getByRole('alertdialog', { name: '이번 달 템플릿으로 지정할까요?' });
  await expect(ask).toBeVisible();
  await expect(ask).toHaveAccessibleDescription('이번 달 체크 목록이 이 템플릿으로 바뀌어요.');
  await page.getByRole('button', { name: useNow ? '지정할게요' : '나중에 할게요' }).click();
  await expect(ask).toHaveCount(0);
  await expect(row(page, name)).toBeVisible();
}

test('보관함: 처음엔 ‘기본 템플릿’ 한 벌(이번 달), 줄 수·계획 금액 + 누르면 그 템플릿 영수증', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole('heading', { name: '월 수입 계획 템플릿', level: 1 })).toBeVisible();
  const list = page.getByRole('list', { name: '월 수입 계획 템플릿' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  // 고른 표시(2026-12-03): 처음엔 ‘기본 템플릿’ 한 벌이 골라져 있음 — 맨 앞 오렌지 체크 원 + 오렌지 테두리.
  // 카드에 상태 문구를 더하지 않고 화면 읽기는 여는 버튼 이름으로
  await expect(page.locator('.hg-tplrow.is-current')).toHaveCount(1);
  await expect(page.locator('.hg-tplrow__pick.is-on')).toHaveCount(1);
  await expect(list.getByText('이번 달 사용 중', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '이번 달 기본 템플릿 열기' })).toBeVisible();
  await expect(page.getByText('계획 100%')).toBeVisible(); // 보조 줄은 월급의 몇 %를 계획했는지(2026-12-03)
  await axe(page);
  // 줄을 누르면 영수증(머리 제목 = 템플릿 이름), ‹는 보관함으로
  await page.getByRole('button', { name: '이번 달 기본 템플릿 열기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/]+$/);
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
  // ‹(좁은 창)·뒤로 모두 보관함으로
  await page.goBack();
  await expect(page.getByRole('heading', { name: '월 수입 계획 템플릿', level: 1 })).toBeVisible();
});

test('320px 보관함에서 큰 금액과 비율이 더 보기 영역을 침범하지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 });
  await open(page, '/salary/plan', (db) => {
    Object.assign(db.me, { monthly_income: 95_000_000_000 });
    const line = db.splits[0]?.split_line[0];
    if (!line) throw new Error('기본 템플릿에 계획 항목이 없어요');
    Object.assign(line, { amount: 90_000_000_000 });
  });
  const card = page.locator('.hg-tplrow.is-current');
  await expect(card.locator('.hg-tplrow__amt')).toHaveText('90,003,060,000원');
  await expect(card.locator('.hg-tplrow__note')).toHaveText('계획 95%');
  const meta = card.locator('.hg-tplrow__meta');
  await expect.poll(() => meta.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('새 템플릿: 복사하면 줄 그대로, 새로 시작하면 빈 템플릿. 이름은 내가 정함', async ({
  page,
}) => {
  await open(page);
  await addTemplate(page, '보너스 달', '기본 템플릿');
  await expect(page.getByRole('list', { name: '월 수입 계획 템플릿' }).getByRole('listitem')).toHaveCount(
    2,
  );
  // 복사본은 줄 수가 같고, 이번 달 템플릿은 그대로 ‘기본 템플릿’
  const bonus = page.getByRole('listitem').filter({ hasText: '보너스 달' });
  await expect(bonus.getByText('계획 100%')).toBeVisible();
  await expect(bonus.locator('.hg-tplrow__pick.is-on')).toHaveCount(0); // 고른 표시는 한 줄에만
  // 새로 시작은 줄 없는 템플릿
  await addTemplate(page, '아낄 때');
  await expect(
    page.getByRole('listitem').filter({ hasText: '아낄 때' }).getByText('계획 0%'),
  ).toBeVisible();
  // 이름 바꾸기
  await page.getByRole('button', { name: '아낄 때 더 보기' }).click();
  await page.getByRole('menuitem', { name: '이름 바꾸기' }).click();
  await page.getByRole('textbox', { name: '템플릿 이름' }).fill('설날 달');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(row(page, '설날 달')).toBeVisible();
  await axe(page);
});

test('이번 달 쓰기: 확인한 줄은 그대로, 안 한 줄만 새 템플릿 줄로', async ({ page }) => {
  // 줄을 더할 여유가 있게 월급을 올리고(월급 넘김 막기에 걸리지 않게), 확인 목록 한 줄은 확인해 둠
  await open(page, '/salary/plan', (db) => {
    Object.assign(db.me, { monthly_income: 5_000_000 });
    const cl = db.checklists[0] as unknown as { pay_check_line: Record<string, unknown>[] };
    const checked = cl.pay_check_line.find((x) => x.name === '식비');
    if (checked) checked.state = 'checked';
  });
  await addTemplate(page, '보너스 달', '기본 템플릿');
  // 복사본에 줄 하나 더(여행)
  await row(page, '보너스 달').click();
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await page.getByRole('button', { name: '직접 정하기' }).click();
  await page.getByRole('textbox', { name: '이름' }).fill('여행');
  await page.getByRole('button', { name: '다음' }).click();
  await fillAmount(page, '매달 얼마씩?', 300000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(
    page.getByRole('region', { name: '지출', exact: true }).getByText('여행', { exact: true }),
  ).toBeVisible();
  // 2026-12-16 ‘템플릿 저장 로직’: 새 줄은 초안이라 먼저 저장한다
  await planSaveNow(page);
  // 안내 문장 없이 화면 맨 아래 ‘이번 달 이 템플릿 쓰기’(2026-12-03 사용자 결정, 2026-12-16 ⋯에서 내림)
  await planAction(page, '이번 달 이 템플릿 쓰기');
  await expect(page.getByText('이번 달은 보너스 달로 해요')).toBeVisible();
  // W-02 확인 목록: 확인한 ‘식비’는 그대로, 새 템플릿의 ‘여행’이 들어옴
  await page.goto('/salary');
  await expect(page.getByText('여행', { exact: true })).toBeVisible();
  await expect(page.getByText('식비', { exact: true })).toBeVisible();
});

test('맨 앞 원을 누르면 바로 이번 달 템플릿(라디오처럼 하나만 켜짐)', async ({ page }) => {
  await open(page);
  await addTemplate(page, '보너스 달', '기본 템플릿');
  const pick = page.getByRole('button', { name: '이번 달은 보너스 달 쓰기' });
  await pick.focus();
  await pick.press('Enter');
  await expect(page.getByText('이번 달은 보너스 달로 해요')).toBeVisible();
  await expect(page.locator('.hg-tplrow__pick.is-on')).toHaveCount(1);
  await expect(
    page.getByRole('listitem').filter({ hasText: '보너스 달' }).locator('.hg-tplrow__pick.is-on'),
  ).toHaveCount(1);
  await expect(page.getByRole('button', { name: '이번 달 보너스 달 열기' })).toBeVisible();
  await expect(page.locator('.hg-tplrow[aria-current="true"]')).toHaveCount(1);
  await expect(page.getByText('이번 달 사용 중', { exact: true })).toHaveCount(0);
  // 이번 달 템플릿의 앞 원은 버튼이 아님(이미 고른 것)
  await expect(page.getByRole('button', { name: '이번 달은 보너스 달 쓰기' })).toHaveCount(0);
  await axe(page);
});

// 2026-12-15 사용자 결정 “템플릿이 한 개만 남아 있을 때는 무조건 이달의 템플릿이고, 삭제도 안 되게 하자”:
// 두 벌 이상일 때만 지울 수 있고(이번 달 쓰는 것도), 한 벌만 남으면 ⋯에 ‘템플릿 지우기’가 없다
test('지우기: 두 벌 이상일 때만, 이번 달 쓰는 것이면 확인창이 더 경고한다', async ({ page }) => {
  await open(page);
  // 한 벌뿐일 때는 지우기 자체가 없다
  await page.getByRole('button', { name: '기본 템플릿 더 보기' }).click();
  await expect(page.getByRole('menuitem', { name: '템플릿 지우기' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await addTemplate(page, '보너스 달', '기본 템플릿');
  // 이번 달 쓰는 템플릿: 두 벌이 되자 지우기가 생기고, 확인창 제목이 ‘이번 달 쓰는’을 못 박는다
  await page.getByRole('button', { name: '기본 템플릿 더 보기' }).click();
  await expect(page.getByRole('menuitem', { name: '이번 달 이 템플릿 쓰기' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: '템플릿 지우기' }).click();
  const ask = page.getByRole('alertdialog', { name: '이번 달 쓰는 기본 템플릿을 지울까요?' });
  await expect(ask).toBeVisible();
  await expect(ask).toContainText('다른 템플릿으로 바뀌어요');
  await page.getByRole('button', { name: '취소' }).click();

  // 다른 템플릿은 평소 확인창
  await page.getByRole('button', { name: '보너스 달 더 보기' }).click();
  await page.getByRole('menuitem', { name: '템플릿 지우기' }).click();
  await expect(page.getByRole('alertdialog', { name: '보너스 달을 지울까요?' })).toBeVisible();
  await page.getByRole('button', { name: '지우기' }).click();
  await expect(page.getByText('템플릿을 지웠어요')).toBeVisible();
  const list = page.getByRole('list', { name: '월 수입 계획 템플릿' });
  await expect(list.getByRole('listitem')).toHaveCount(1);

  // 다시 한 벌이 되면 지우기가 사라진다
  await page.getByRole('button', { name: '기본 템플릿 더 보기' }).click();
  await expect(page.getByRole('menuitem', { name: '템플릿 지우기' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await axe(page);
});

test('옛 링크: 쿼리·해시가 붙은 /salary/plan은 이번 달 템플릿 영수증으로', async ({ page }) => {
  await open(page, '/salary/plan?from=home#saving');
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+\?from=home#saving$/);
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
});
