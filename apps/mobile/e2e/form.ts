import { expect, type Page } from '@playwright/test';

// 한 화면 입력(FormScreen) 도우미(2026-11-23). 터치 기기는 금액 칸을 누르면 키패드 시트, 마우스는 칸에 바로 입력
// 2026-12-02: 창 너비가 아니라 입력 방식으로 봄(앱이 쓰는 `useTouch`와 같은 판정).
// 지금 프로젝트는 narrow만 hasTouch라 결과가 같지만, 기준이 다르면 조용히 어긋남
const touch = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

/** 금액 칸(매달 금액) 채우기 */
export async function fillAmount(page: Page, label: string, value: number | string) {
  if (!(await touch(page))) return page.getByLabel(label, { exact: true }).fill(String(value));
  await page
    .getByRole('button', { name: new RegExp(`^${label.replace(/[?.*+()]/g, '\\$&')},`) })
    .click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel(label, { exact: true }).fill(String(value));
  await dlg.getByRole('button', { name: '확인' }).click();
}

/** 접힌 줄 금액 시트(목표 금액, 이미 모은 금액) */
export async function foldAmount(page: Page, label: string, value: number | string) {
  await page
    .getByRole('button', { name: new RegExp(`^${label.replace(/[?.*+()]/g, '\\$&')},`) })
    .click();
  const dlg = page.getByRole('dialog', { name: label });
  await dlg.getByLabel(label, { exact: true }).fill(String(value));
  await dlg.getByRole('button', { name: '확인' }).click();
  await expect(dlg).toHaveCount(0);
}

/**
 * 이름(W-11·W-01e 1단계, 2026-12-02 ‘주제 탭 + 그림 칩’): 칩이면 그 칩이 있는 주제 탭으로 넘긴 뒤 칩,
 * 아니면 질문 줄 오른쪽 ‘직접 정하기’ → 이름 시트 → ‘다음’. 고르면 바로 2단계로 넘어간다
 */
export async function pickName(page: Page, name: string, chip = false) {
  if (chip) {
    const btn = page.getByRole('button', { name, exact: true });
    if (!(await btn.isVisible())) {
      for (const tab of await page.getByRole('tab').all()) {
        await tab.click();
        if (await btn.isVisible()) break;
      }
    }
    return btn.click();
  }
  await page.getByRole('button', { name: '직접 정하기', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('항목 이름', { exact: true }).fill(name);
  await dlg.getByRole('button', { name: '다음' }).click();
  await expect(dlg).toHaveCount(0);
}

/** F-03 자산·부채 추가 한 화면: 묶음 칩 → 종류 칩(2026-11-24). 이름은 종류 칩이 채움 */
export async function pickAssetKind(page: Page, grp: string, kind: string) {
  // 2026-11-30 F-03 맨 위는 칩 표(자주 쓰는 것 + 더 보기), 묶음·세부 종류 칩은 ‘직접 고르기’로 펼침
  const groups = page.getByRole('group', { name: '묶음', exact: true });
  if (!(await groups.isVisible())) await page.getByRole('button', { name: '직접 고르기' }).click();
  await groups.getByRole('button', { name: grp, exact: true }).click();
  await page
    .getByRole('group', { name: grp, exact: true })
    .getByRole('button', { name: kind, exact: true })
    .click();
}

/** 이름 칸 */
export async function fillAssetName(page: Page, name: string) {
  await page.getByLabel('이름', { exact: true }).fill(name);
}

/** 접힌 줄 눌러 시트 열기 */
export async function openFold(page: Page, label: string) {
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
  return page.getByRole('dialog', { name: label });
}

/** 글자 칸 시트(납입 회차, 금리) */
export async function foldText(page: Page, label: string, value: string) {
  const dlg = await openFold(page, label);
  await dlg.getByLabel(label, { exact: true }).fill(value);
  await dlg.getByRole('button', { name: '확인' }).click();
  await expect(dlg).toHaveCount(0);
}

/** 금액 칸 값 확인(예: '100,000'): 마우스는 칸 값, 터치는 칸 버튼 이름 “라벨, 100,000원” */
export async function expectAmount(page: Page, label: string, text: string) {
  if (!(await touch(page)))
    return expect(page.getByLabel(label, { exact: true })).toHaveValue(text);
  await expect(
    page.getByRole('button', { name: `${label}, ${text}원`, exact: true }),
  ).toBeVisible();
}

/**
 * 추가 화면(W-11·W-01e) 2단계 질문 문장(“적금을 매달 100,000원씩 모을까요?”).
 * 2026-12-16 사용자 결정으로 큰 히어로(h2)를 없애고 같은 글을 질문 줄(h3 `.hg-form__qtitle`)로 내렸다
 */
export const formQuestion = (page: Page) => page.locator('.hg-form__qbig').first();
