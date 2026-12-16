import { expect, type Page } from '@playwright/test';

// W-01 맨 아래 작은 글자 버튼 묶음(2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 머리 ⋯ 안에 있던
// ‘이번 달 이 템플릿 쓰기 / 순서 바꾸기 / 공유하기’를 화면 맨 아래로 내리고, ⋯ 자리에는 ‘저장하기’를 뒀다)
export const planFoot = (page: Page) => page.locator('.hg-planfoot');

/** 맨 아래 글자 버튼 하나를 누름 */
export async function planAction(page: Page, name: string) {
  await planFoot(page).getByRole('button', { name, exact: true }).click();
}

/** 맨 아래 버튼 글자(없으면 빈 목록) */
export async function planItems(page: Page): Promise<string[]> {
  await expect(page.locator('.hg-plancard').first()).toBeVisible();
  if ((await planFoot(page).count()) === 0) return [];
  return (await planFoot(page).getByRole('button').allTextContents()).map((t) => t.trim());
}

/** 머리 ‘저장하기’(변경사항이 있을 때만 활성) */
export const planSave = (page: Page) =>
  page.getByRole('button', { name: '저장하기', exact: true }).first();

/** 고친 것을 저장하고 Toast를 기다림 */
export async function planSaveNow(page: Page) {
  await planSave(page).click();
  await expect(page.getByText('저장했어요', { exact: true })).toBeVisible();
}
