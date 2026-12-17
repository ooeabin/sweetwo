import { test, expect, type Page } from '@playwright/test';
import { mockOnboarding, seed } from './mocks';
import { planAction, planItems } from './plan-menu';

// 구역 2 W-01 화면 고침(2026-11-23): 긴 시트의 ‘확인’이 화면 안, ⋯ 팝오버가 화면 안, 새 항목 강조 2초 + 시트는 그 뒤,
// 편집 모드 ‘지우기’ 회색. 휴대폰 크기(375x640)에서 확인한다.
const NOW = new Date('2026-10-07T10:00:00+09:00');

async function open(page: Page, url: string, h = 640) {
  await page.setViewportSize({ width: 375, height: h });
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto(url);
  return db;
}

// 2026-12-04 ‘두 시트 통일’로 줄 금액 시트는 금액 칸(터치면 키패드)뿐이라 가리키는 화면에서는 낮은 창에서도
// 넘치지 않는다. 넘치든 아니든 지킬 것: 시트가 화면 안에 들어오고 ‘확인’이 가려지지 않으며, 넘치면 본문만 스크롤
test('줄 고치기 시트는 낮은 화면에서도 ‘확인’이 화면 안(넘치면 본문만 스크롤)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // 올라오는 움직임이 끝난 자리로 잼
  await open(page, '/salary/plan/current', 420);
  await page.getByRole('button', { name: /^공과금/ }).click();
  const sheet = page.getByRole('dialog', { name: '공과금 금액' });
  await expect(sheet).toBeVisible();
  const ok = sheet.getByRole('button', { name: '확인', exact: true });
  await expect(ok).toBeVisible();
  const r = await page.evaluate(() => {
    const s = document.querySelector('.hg-sheet')?.getBoundingClientRect();
    const b = document.querySelector('.hg-sheet__actions button')?.getBoundingClientRect();
    const body = document.querySelector('.hg-sheet__body');
    return {
      vh: window.innerHeight,
      sheetTop: s?.top ?? -1,
      sheetBottom: s?.bottom ?? 9999,
      btnBottom: b?.bottom ?? 9999,
      scrolls: !!body && body.scrollHeight > body.clientHeight,
      // 넘칠 때 스크롤되는 곳은 시트 본문(시트가 화면 밖으로 밀리지 않음)
      bodyOverflow: body ? getComputedStyle(body).overflowY : '',
    };
  });
  expect(r.sheetTop).toBeGreaterThanOrEqual(0);
  expect(r.sheetBottom).toBeLessThanOrEqual(r.vh + 1);
  expect(r.btnBottom).toBeLessThanOrEqual(r.vh);
  expect(r.bodyOverflow).toBe('auto');
  if (r.scrolls) expect(r.sheetBottom).toBeLessThanOrEqual(r.vh + 1);
});

// 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 머리 ⋯(팝오버)는 없애고 그 안의 기능을 맨 아래 글자 버튼으로 내렸다
test('맨 아래 글자 버튼 묶음은 화면 왼쪽·오른쪽 안에 들어옴', async ({ page }) => {
  await open(page, '/salary/plan/current');
  await expect(page.getByRole('button', { name: '더 보기' })).toHaveCount(0);
  const foot = page.locator('.hg-planfoot');
  await expect(foot).toBeVisible();
  const r = await foot.evaluate((el) => {
    const b = el.getBoundingClientRect();
    return { l: b.left, r: b.right, w: document.documentElement.clientWidth };
  });
  expect(r.l).toBeGreaterThanOrEqual(0);
  expect(r.r).toBeLessThanOrEqual(r.w);
});

test('새 항목 강조: 바탕·여백은 그대로, 이름·금액 글자만 2초간 오렌지, “같이 모을까요?” 시트는 그 뒤에', async ({
  page,
}) => {
  await open(page, '/salary/plan?new=goal-h&ask=invite');
  const row = page.locator('.hg-receipt__row.is-new');
  await expect(row).toHaveCount(1);
  const before = await row.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const main = el.querySelector('.hg-receipt__main')?.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      bg: cs.backgroundColor,
      pad: cs.padding,
      h: r.height,
      mainLeft: main?.left,
      name: getComputedStyle(el.querySelector('.hg-receipt__name') as Element).color,
      amt: getComputedStyle(el.querySelector('.hg-receipt__amt') as Element).color,
      accent: (() => {
        const p = document.createElement('i');
        document.body.append(p);
        p.style.color = 'var(--accent-app-text)';
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      })(),
    };
  });
  expect(before.bg).toBe('rgba(0, 0, 0, 0)');
  expect(before.pad).toBe('0px');
  expect(before.name).toBe(before.amt);
  expect(before.name).toBe(before.accent);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByRole('dialog')).toHaveCount(1, { timeout: 3000 });
});

test('새 항목 강조: ‘동작 줄이기’면 전환 없이 오렌지 글자 2초 뒤 원래대로', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/salary/plan?new=goal-h');
  const row = page.locator('.hg-receipt__row.is-new');
  await expect(row).toHaveCount(1);
  const name = row.locator('.hg-receipt__name');
  expect(await name.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  expect(await row.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  const orange = await name.evaluate((el) => getComputedStyle(el).color);
  await expect(row).toHaveCount(0, { timeout: 5000 });
  const ink = await page
    .locator('.hg-receipt__name')
    .first()
    .evaluate((el) => getComputedStyle(el).color);
  expect(ink).not.toBe(orange);
});

// 2026-12-16 사용자 결정으로 요약 문장 “월 수입의 40%를 모으고 있어요”를 없애, 그 퍼센트 색 테스트도 지웠다
// (남은 문장은 월 수입을 넘겼을 때의 경고뿐이고 그 금액 색은 .hg-over로 따로 본다)

// 2026-12-16 사용자 결정 “순서바꾸기할 때 완료 버튼은 다른 곳으로 배치해야겠다”: 머리 오른쪽은
// 순서 바꾸기 중에도 ‘저장하기’ 그대로(순서도 저장해야 반영된다)이고, ‘완료’는 맨 아래 버튼 묶음 자리로 내렸다
test('순서 바꾸기: 줄 지우기 버튼 없음, 머리는 ‘저장하기’ 그대로, ‘완료’는 맨 아래', async ({
  page,
}) => {
  await open(page, '/salary/plan/current');
  const save = page.getByRole('button', { name: '저장하기', exact: true }).first();
  const before = await save.boundingBox();
  // 평소 맨 아래 버튼: 순서 바꾸기·공유하기
  expect(await planItems(page)).toEqual(expect.arrayContaining(['순서 바꾸기', '공유하기']));
  await planAction(page, '순서 바꾸기');
  await expect(page.locator('.hg-receipt__del')).toHaveCount(0);
  // 머리 ‘저장하기’는 자리·크기 그대로(버튼이 튀지 않음)
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(save).toBeVisible();
  expect(await save.boundingBox()).toEqual(before);
  // 맨 아래는 ‘완료’ 하나
  expect(await planItems(page)).toEqual(['완료']);
  await planAction(page, '완료');
  expect(await planItems(page)).toEqual(expect.arrayContaining(['순서 바꾸기', '공유하기']));
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(await save.boundingBox()).toEqual(before);
});

// 2026-12-04 ‘두 시트 통일’: 줄 상세(W-01d) 맨 아래 빨간 글자 버튼 “항목 지우기”.
// 2026-12-17 사용자 결정: 금액 시트에도 ‘상세 보기’ 옆 빨간 밑줄 ‘항목 지우기’ — 확인창 없이 초안에서만 뺀다
test('항목 지우기: 금액 시트 ‘상세 보기’ 옆(초안에서 빼기)과 줄 상세 맨 아래', async ({ page }) => {
  await open(page, '/salary/plan/current');
  await page.getByRole('button', { name: /^공과금/ }).click();
  const sheet = page.getByRole('dialog', { name: '공과금 금액' });
  const sheetDel = sheet.getByRole('button', { name: '항목 지우기', exact: true });
  await expect(sheetDel).toHaveClass(/hg-btn--danger-text/);
  const see = sheet.getByRole('button', { name: '상세 보기' });
  // 나란히 한 줄(시트가 올라오는 동안 재지 않게 poll)
  await expect
    .poll(async () => {
      const [a, b] = [await see.boundingBox(), await sheetDel.boundingBox()];
      return Math.abs((a?.y ?? 0) - (b?.y ?? 100));
    })
    .toBeLessThan(2);
  await see.click();
  const del = page.getByRole('button', { name: '공과금 항목 지우기' });
  await expect(del).toBeVisible();
  await expect(del).toHaveText('항목 지우기');
  await expect(page.getByText('줄 지우기')).toHaveCount(0);

  await page.goBack();
  await page.getByRole('button', { name: /^공과금/ }).click();
  await page
    .getByRole('dialog', { name: '공과금 금액' })
    .getByRole('button', { name: '항목 지우기', exact: true })
    .click();
  // 2026-12-17 사용자 결정: 초안에서 빼는 것도 확인창으로 묻는다(시트는 먼저 닫힌다)
  await expect(page.getByRole('dialog', { name: '공과금 금액' })).toHaveCount(0);
  await page
    .getByRole('alertdialog', { name: '공과금을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page.getByRole('button', { name: /^공과금/ })).toHaveCount(0);
});

test('W-14 쓸 곳 메모가 비면 “메모 추가”는 아래 고정 주 버튼(2026-11-26 빈 상태 A안)', async ({
  page,
}) => {
  await open(page, '/salary/items/goal-h/notes', 844);
  const title = page.getByText('아직 메모가 없어요');
  await expect(title).toBeVisible();
  // 버튼은 하나(아래 고정 바), 목록 아래 AddRow는 없음
  await expect(page.getByRole('button', { name: /메모 추가/ })).toHaveCount(1);
  const add = page.locator('.hg-stickybar').getByRole('button', { name: '메모 추가' });
  await expect(add).toBeVisible();
  await expect(add).toHaveClass(/hg-btn--primary/);
  const b = await add.boundingBox();
  expect((b?.y ?? 0) + (b?.height ?? 0)).toBeGreaterThan(844 - 120);
});
