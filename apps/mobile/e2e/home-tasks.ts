import { expect, type Locator, type Page } from '@playwright/test';

// 홈 할 일 띠(19 ‘띠 하나로 묶기’, 2026-11-16 4차 검토): 할 일이 하나면 그 띠, 둘 이상이면 띠 하나(첫 할 일 문장 + “+n”, 읽기 이름 “할 일 n개”) → 목록 시트(“할 일”)

// 묶음 띠(2026-11-20): 가장 앞선 할 일 문장 + 오른쪽 “+n”, 화면 읽기 이름은 “할 일 n개”
const isGroup = async (band: Locator) => (await band.locator('.hg-hubband__more').count()) > 0;

/**
 * 할 일 하나를 누를 곳.
 * 2026-12-14 사용자 결정으로 띠에서 **바로 가는 것은 인라인 행동 글자가 있는 띠**(초대·이번 달 체크)뿐이고,
 * 그 밖(긴 문장)은 띠를 누르면 목록 시트가 열려 거기서 그 줄을 누른다. 묶음 띠(“할 일 n개”)도 같다
 */
export async function homeTask(page: Page, text: string | RegExp): Promise<Locator> {
  const band = page.locator('.hg-hubband').first();
  await expect(band).toBeVisible();
  // 띠 8번(글자 버튼 둘)은 띠 전체가 버튼이 아니라 그대로 돌려준다
  if ((await band.locator('.hg-hubband__btns').count()) > 0) return band;
  // 인라인 행동 글자(‘확인하기’ 등)가 있으면 띠가 바로 그 할 일. 없으면 꺾쇠만 있어 글자가 비어 있다
  const inline = ((await band.locator('.hg-hubband__go').innerText()) || '').trim() !== '';
  if (inline && !(await isGroup(band))) return band;
  await band.click();
  return page.getByRole('dialog', { name: '할 일' }).getByRole('button', { name: text });
}

/** 지금 홈 할 일 문장들(시트를 열었으면 닫고 돌아옴) */
export async function homeTaskTexts(page: Page): Promise<string[]> {
  const band = page.locator('.hg-hubband').first();
  await expect(band).toBeVisible();
  // 할 일이 하나면 띠 안에 행동 버튼(‘확인하기’ 등)이 같이 있어 그 줄은 빼고 문장만 돌려준다
  if (!(await isGroup(band)))
    return [((await band.locator('.hg-hubband__text').innerText()) || (await band.innerText())).trim()];
  await band.click();
  const sheet = page.getByRole('dialog', { name: '할 일' });
  await expect(sheet).toBeVisible();
  const out = await sheet.locator('.hg-listrow__label').allInnerTexts();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  return out;
}
