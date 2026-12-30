import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, seed, mockV22Settings } from './mocks';

// 뒤로 가기(2026-12-08 사용자 제보 “이전 버튼이 이상한 화면으로 가는 경우가 있다”):
// 고치기·추가처럼 저장하면 끝나는 화면은 **흐름을 기록에 남기지 않는다** — 저장한 뒤 뒤로를 누르면
// 중간 단계(고르는 화면)로 되돌아가거나 같은 화면이 한 번 더 나오지 않고, 흐름에 들어오기 전 화면이 나온다.
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, path: string) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  await mockV22Settings(page, db as unknown as Parameters<typeof mockV22Settings>[1], NOW);
  await page.goto(path);
  return db;
}

/** 좁은 창 머리 제목(h1) */
const headTitle = (page: Page) => page.getByRole('heading', { level: 1 }).first();

test('두 사람 사이 → 결혼한 날(2단계)을 저장하면, 뒤로는 ‘내 정보’가 아니라 설정으로', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/settings');
  await expect(headTitle(page)).toHaveText('설정');
  await page.getByRole('button', { name: /^내 정보/ }).click();
  await expect(headTitle(page)).toHaveText('내 정보');

  await page.getByRole('button', { name: /^두 사람 사이/ }).click();
  await expect(page.getByRole('heading', { name: '현재 두 사람은 어떤 사이예요?' })).toBeVisible();
  // 지금 값(결혼했어요)과 다른 사이를 고르고 ‘다음’을 누르면 날짜 단계로 간다(2026-12-30 고르기만으로는 안 넘어감)
  await page.getByRole('radio', { name: '결혼 준비 중이에요' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(headTitle(page)).toHaveText('결혼 예정일');
  await page.getByRole('button', { name: /^(아직 안 정했어요|나중에 입력할게요)$/ }).click();

  // 저장하고 내 정보로 돌아옴
  await expect(headTitle(page)).toHaveText('내 정보');
  // 뒤로: 고르는 화면(두 사람 사이)이 아니라 설정으로 — 흐름은 기록에 남지 않는다
  await page.goBack();
  await expect(page.getByRole('heading', { name: '현재 두 사람은 어떤 사이예요?' })).toHaveCount(0);
  await expect(headTitle(page)).toHaveText('설정');
});

test('내 이름 고치고 저장하면, 뒤로는 같은 화면이 아니라 설정으로', async ({ page }, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 흐름');
  await open(page, '/settings');
  await expect(headTitle(page)).toHaveText('설정');
  await page.getByRole('button', { name: /^내 정보/ }).click();
  await expect(headTitle(page)).toHaveText('내 정보');
  await page.getByRole('button', { name: /^이름/ }).click();
  await expect(page.getByRole('heading', { name: '내 이름이나 애칭을 알려 주세요' })).toBeVisible();
  await page.getByLabel('이름', { exact: true }).fill('찬우2');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(headTitle(page)).toHaveText('내 정보');

  await page.goBack();
  await expect(headTitle(page)).toHaveText('설정');
});
