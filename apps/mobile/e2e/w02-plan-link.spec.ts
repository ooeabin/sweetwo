import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { checkRow, doneRow, goRow, skippedRow, uncheckRow } from './w02-row';
import { chanwoo, type MemDb, mockOnboarding, seed } from './mocks';
import { planSaveNow } from './plan-menu';

// W-02 이번 달 월급 체크 새 구조(20 W-02, 2026-11-19) + W-01 금액 바꾸기 Toast(7번).
// 찬우 350만 원 25일, 9월 월급 체크리스트: 저금 청약 44만·내 집 마련 95만, 지출 고정지출 88만·식비(생활비 묶음) 88만·용돈 35만(합 350만).
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
type Line = Record<string, unknown>;
const linesOf = (db: MemDb, i = 0) => db.checklists[i]?.pay_check_line as Line[];
const mark = (l: Line | undefined, state: string, actual: number | null = null, by = chanwoo.id) =>
  l && Object.assign(l, { state, actual, checked_by: by, checked_at: '2026-09-26T01:00:00Z' });

async function open(page: Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  return db;
}

/** 상태 줄(2026-11-23 C안): 줄 전체가 버튼. 점·›는 그래픽이라 화면 읽기 이름이 “{이름} {금액}, 확인할 것” 등 */
const names = (page: Page) => page.locator('.hg-transfer__label');

test('종이의 체크 칸을 눌러도 확인창으로 묻고(2026-12-14 ADR 0014) 전체 탭에서 순서는 그대로', async ({
  page,
}) => {
  await open(page);
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,500,000원');
  await expect(page.getByText('5개 중 0개 확인')).toHaveCount(0); // 2026-11-23 없앰
  // 밑줄 탭 숫자
  await expect(page.getByRole('tab', { name: /^전체 5$/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab', { name: /^남음 5$/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /^완료 0$/ })).toBeVisible();
  const paper = page.locator('.hg-w02paper');
  await expect(page.locator('.hg-frame')).toHaveClass(/hg-frame--alt/);
  await expect(paper).toHaveCount(2);
  await expect(paper.locator('.hg-w02paper__pin')).toHaveCount(0);
  expect(await paper.first().evaluate((el) => getComputedStyle(el, '::after').content)).toBe('""');
  await expect(paper.getByRole('checkbox')).toHaveCount(5);
  await expect(page.locator('.hg-transfer--act.is-go')).toHaveCount(5);
  await expect(goRow(page, '청약')).toBeVisible();
  // 줄 = 이름 + 금액, 종류 보조 줄 없음(2026-11-23), 목표 금액 진행·묶음 머리 없음
  await expect(page.locator('.hg-transfer', { hasText: '내 집 마련' })).not.toContainText(
    '저축·투자',
  );
  await expect(page.locator('.hg-transfer', { hasText: '내 집 마련' })).not.toContainText('1억');
  await expect(page.locator('.hg-checkgroup')).toHaveCount(0);
  // 2026-12-14 사용자 결정 ‘체크할 때마다 컨펌창’(ADR 0014 결정 3): 체크 칸도 바로 저장하지 않고 줄 시트를 연다
  const check = paper.getByRole('checkbox', { name: '청약 확인', exact: true });
  const amount = paper.locator('.hg-transfer', { hasText: '청약' }).locator('.hg-transfer__amount');
  const strike = () =>
    amount.evaluate((el) => {
      const style = getComputedStyle(el, '::after');
      return [style.borderTopStyle, style.animationName];
    });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await check.click();
  await expect(check).not.toBeChecked();
  await page.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  await expect(check).toBeChecked();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(names(page)).toHaveText(['청약', '내 집 마련', '공과금', '식비', '용돈']);
  await expect(doneRow(page, '청약')).toBeVisible();
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,500,000원');
  // 2026-12-04 사용자 결정: Toast ‘되돌리기’ 없음 — 줄을 다시 눌러 체크를 푼다
  await expect(page.locator('.hg-toast').getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await expect(check).not.toHaveAttribute('aria-busy', 'true');
  await expect.poll(strike).toEqual(['solid', 'hg-strike']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(strike).toEqual(['solid', 'none']);
  await check.press('Space');
  await page.getByRole('dialog').getByRole('button', { name: '체크 해제하기' }).click();
  await expect(check).not.toBeChecked();
  await expect.poll(strike).toEqual(['none', 'none']);
  await expect(names(page)).toHaveText(['청약', '내 집 마련', '공과금', '식비', '용돈']);
  // 탭: 남음 / 완료
  await checkRow(page, '청약');
  await checkRow(page, '공과금');
  await page.getByRole('tab', { name: /^완료 2$/ }).click();
  await expect(names(page)).toHaveText(['청약', '공과금']);
  await page.getByRole('tab', { name: /^남음 3$/ }).click();
  await expect(names(page)).toHaveText(['내 집 마련', '식비', '용돈']);
  await axe(page);
});

test('줄 나머지를 누르면 줄 시트, 완료 버튼은 시트에서 체크 해제하기', async ({ page }) => {
  const db = await open(page);
  mark(linesOf(db)[0], 'checked');
  await page.goto('/salary');
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  const sheet = page.getByRole('dialog', { name: '식비 880,000원' });
  await expect(sheet.getByRole('button', { name: '계획대로 했어요' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: '다른 금액으로 했어요' })).toBeVisible();
  // 2026-12-18 사용자 결정 “‘이번 달은 건너뛸게요’ 기능 자체를 없애자” + “상세 보기 제거”
  await expect(sheet.getByRole('button', { name: '이번 달은 건너뛸게요' })).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: '상세 보기' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // 완료 버튼 → 시트 → 체크 해제하기
  await uncheckRow(page, '청약');
  await expect.poll(() => linesOf(db)[0]?.state).toBe('wait');
  await expect(goRow(page, '청약')).toBeVisible();
});

test('다 확인: 같은 종이에 완료 상태와 목록을 함께 보여 주고, 체크를 풀면 남은 항목을 보여 줌', async ({
  page,
}) => {
  const db = await open(page);
  linesOf(db)
    .slice(0, 4)
    .forEach((l) => mark(l, 'checked'));
  await page.goto('/salary');
  await expect(page.getByRole('tab', { name: '남음 1' })).toBeVisible();
  // 2026-12-14 ADR 0014 결정 4: 마지막 줄 시트는 결산이 끝난다고 먼저 알려 주고,
  // 확인하면 “이번 달 결산을 마쳤어요” 안내가 뜬다(‘결산표 보기’는 광고 뒤 W-21, 아래 따로 본다)
  await goRow(page, '용돈').click();
  await expect(page.getByRole('dialog')).toContainText('이 항목을 확인하면 이번 달 결산이 끝나요');
  await page.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  const close = page.getByRole('alertdialog', { name: '이번 달 결산을 마쳤어요' });
  await expect(close).toBeVisible();
  // Toast는 체크한 순간 뜨므로 안내 창이 떠 있는 동안에 본다(닫고 나서 보면 이미 사라졌을 수 있음)
  const toast = page.locator('.hg-toast');
  await expect(toast).toContainText('9월 25일 월 수입, 계획대로 됐어요');
  await close.getByRole('button', { name: '나중에 볼게요' }).click();
  await expect(page).toHaveURL(/\/salary$/);
  // 2026-12-18 사용자 결정: 완료는 금액 바로 아래 한 줄(공유하기·모은 금액 줄 없앰), 탭은 그대로
  await expect(page.getByText(/계획 체크 완료!$/)).toBeVisible();
  await expect(page.locator('.hg-w02hero__saved')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,500,000원');
  // ‘남음’이 비면 ‘전체’로 돌아가 목록이 사라지지 않는다(2026-12-18 사용자 결정)
  await expect(page.getByRole('tab', { name: /^전체/ })).toBeVisible();
  await expect(page.locator('.hg-w02paper .hg-transfer')).toHaveCount(5);
  await expect(page.getByRole('button', { name: '공유하기' })).toHaveCount(0);
  await axe(page);
  // 2026-12-04: Toast ‘되돌리기’ 없음 — 같은 종이에서 체크를 풀면 일반 상태
  await expect(toast.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await uncheckRow(page, '용돈');
  await expect(page.getByText(/계획 체크 완료!$/)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /^남음 1$/ })).toBeVisible();
  // 옛 W-02 끝 주소는 W-02로
  await page.goto('/salary/done');
  await expect(page).toHaveURL(/\/salary$/);
});

test('다 확인 + 건너뜀이 섞여도 완료 한 줄만(2026-12-18: 공유하기·모은 금액 줄 없앰)', async ({
  page,
}) => {
  const db = await open(page);
  linesOf(db).forEach((l) => mark(l, 'checked'));
  mark(linesOf(db)[0], 'skipped');
  mark(linesOf(db)[3], 'checked', 700_000);
  await page.goto('/salary');
  await expect(page.getByText(/계획 체크 완료!$/)).toBeVisible();
  await expect(page.locator('.hg-w02hero__saved')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '공유하기' })).toHaveCount(0);
  await expect(skippedRow(page, '청약')).toContainText('건너뜀');
  // 건너뜀 줄 → 시트 → ‘계획대로 했어요’로 체크
  await skippedRow(page, '청약').click();
  await page.getByRole('dialog').getByRole('button', { name: '계획대로 했어요' }).click();
  await expect.poll(() => linesOf(db)[0]?.state).toBe('checked');
});

test('줄은 월 수입 계획 순서(sort)대로(남은 줄 먼저)', async ({ page }) => {
  const db = await open(page);
  // 서버가 순서 없이 돌려줘도 sort로 맞춤
  linesOf(db).reverse();
  await page.goto('/salary');
  await expect(names(page)).toHaveText(['청약', '내 집 마련', '공과금', '식비', '용돈']);
});

test('누구 몫 칩과 종류별 포스트잇: 사람 칩에는 제 몫 + 같이 줄의 제 몫(2026-12-18)', async ({
  page,
}) => {
  const db = await open(page);
  Object.assign(db.me, { nickname: '댕' });
  Object.assign(db.space ?? {}, { created_by: 'starter' });
  db.partner = { ...db.me, id: 'starter', nickname: '냥' };
  for (const goal of db.goals) goal.owner_user_id = chanwoo.id;
  const ownerIds = [chanwoo.id, chanwoo.id, null, chanwoo.id, 'starter'];
  for (const [index, line] of (db.splits[0]?.split_line ?? []).entries()) {
    line.user_id = ownerIds[index] ?? null;
  }
  const checkLines = linesOf(db);
  for (const [index, line] of checkLines.entries()) line.user_id = ownerIds[index] ?? null;
  const joint = checkLines[2];
  if (!joint) throw new Error('같이 내는 확인 줄이 없어요');
  Object.assign(joint, { split_line_id: 'shared-spend', user_id: chanwoo.id });
  checkLines.push({ ...joint, id: 'joint-partner-line', user_id: 'starter', planned: 220_000 });
  await page.goto('/salary');

  const owners = page.getByRole('group', { name: '누구 몫이에요?' });
  await expect(owners.getByRole('button')).toHaveText(['냥', '댕', '두 사람']);
  await expect(owners.getByRole('button', { name: '댕' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hg-w02paper').getByRole('heading')).toHaveText(['저축·투자', '지출']);
  const amountRow = page.locator('.hg-w02hero__amtrow');
  await expect(amountRow.locator('.hg-sr')).toHaveText('댕의 월 수입');
  await expect(page.locator('.hg-w02hero__caption')).toHaveCount(0);
  const remaining = page.locator('.hg-w02paper__left');
  await expect(remaining).toHaveText(['2개 남음', '2개 남음']);
  // 2026-12-18 사용자 결정 “각각 프로필에서도 같이 항목 중 해당하는 금액이 있어야 함”:
  // 내 칩에는 내 몫 줄 셋 + ‘같이’ 공과금의 내 몫 하나
  await expect(page.getByRole('tab', { name: '전체 4' })).toBeVisible();
  await expect(names(page)).toContainText(['공과금']);
  // 2026-12-18 사용자 결정 “월 수입도 개개인 각각의 걸로 보여 줘”: 사람 칩은 그 사람 월 수입
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('3,500,000원');

  await owners.getByRole('button', { name: '냥' }).focus();
  await owners.getByRole('button', { name: '냥' }).press('Enter');
  await expect(page.locator('.hg-w02paper').getByRole('heading')).toHaveText(['지출']);
  await expect(amountRow.locator('.hg-sr')).toHaveText('냥의 월 수입');
  await expect(amountRow.getByText('보기 전용')).toBeVisible();
  await expect(remaining).toHaveText(['2개 남음']);
  // 상대 칩: 상대 몫 줄 + ‘같이’ 줄의 상대 몫(내가 체크할 수 없어 체크 칸 없음)
  await expect(page.getByRole('tab', { name: '전체 2' })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);

  await owners.getByRole('button', { name: '두 사람' }).click();
  await expect(amountRow.locator('.hg-sr')).toHaveText('두 사람의 월 수입');
  await expect(amountRow.getByText('보기 전용')).toHaveCount(0);
  await expect(remaining).toHaveText(['2개 남음', '4개 남음']);
  // ‘두 사람’ 칩: 두 사람 월 수입 합 + 두 사람의 모든 확인 줄(2026-12-18 사용자 결정
  // “우리 둘 칩 내용에는 ‘같이’에 해당하는 내용 외에도 모든 항목들 다 보여야 함”)
  await expect(page.locator('.hg-w02hero__amt')).toHaveText('7,000,000원');
  await expect(page.getByRole('tab', { name: '전체 6' })).toBeVisible();
  // 2026-12-18 사용자 결정: ‘전체’ 칩에서는 모든 항목이 이름 머리 + 사람별 줄 모양
  await expect(page.locator('.hg-checkitem__head')).toContainText(['공과금']);
  await expect(page.locator('.hg-checkitem')).toHaveCount(5);
  // 내 몫 줄만 체크할 수 있다(내 줄 넷)
  await expect(page.getByRole('checkbox')).toHaveCount(4);
  await axe(page);
  mark(checkLines[0], 'checked');
  await page.reload();
  await page.getByRole('tab', { name: '완료 1' }).click();
  await expect(remaining).toHaveText(['1개 남음']);
  for (const line of checkLines) if (line.user_id === chanwoo.id) mark(line, 'checked');
  await page.reload();
  await expect(page.getByText('댕의 체크 완료')).toBeVisible();
  await expect(remaining).toHaveText(['확인 완료', '확인 완료']);
});

test('다른 금액으로 했어요: 시트 안에서 금액·사유를 받아 바로 확인(2026-12-18 사용자 결정)', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary');
  await page.locator('.hg-transfer__open', { hasText: '식비' }).click();
  await page.getByRole('button', { name: '다른 금액으로 했어요' }).click();
  // 화면을 넘기지 않고 같은 시트에서 받는다
  await expect(page).toHaveURL(/\/salary$/);
  const sheet = page.getByRole('dialog');
  const money = sheet.getByLabel('얼마로 했어요?');
  await expect(money).toHaveValue('0'); // 2026-12-18 사용자 결정: 기본값 0원
  // 2026-12-18 제보 “한 글자 쓰고 아웃 포커스”: 글자를 쳐도 칸에 포커스가 남는다
  await money.fill('80000');
  await money.press('0');
  await expect(money).toHaveValue('800,000');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.tagName)).toBe('INPUT');
  await sheet.getByLabel('왜 달라졌어요? (선택)').fill('공과금이 덜 나왔어요');
  await sheet.getByRole('button', { name: '확인' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect
    .poll(() => (linesOf(db).find((l) => l.name === '식비') as Line | undefined)?.actual)
    .toBe(800_000);
  expect((linesOf(db).find((l) => l.name === '식비') as Line | undefined)?.note).toBe(
    '공과금이 덜 나왔어요',
  );
  // 줄에는 계획 금액과 사유가 보조 줄로(2026-12-18)
  await expect(doneRow(page, '식비')).toContainText('계획 880,000원, 공과금이 덜 나왔어요');
  // 체크 해제 시트에도 요약(같은 날 사용자 결정)
  await doneRow(page, '식비').click();
  const done = page.getByRole('dialog');
  await expect(done).toContainText('계획 880,000원 → 800,000원');
  await expect(done).toContainText('공과금이 덜 나왔어요');
  await expect(done.getByRole('button', { name: '체크 해제하기' })).toBeVisible();
});

test('W-01에는 머리 링크 “이번 달 수입 체크 ›”가 없음(2026-11-19), W-02에도 머리 링크·‘+ 추가’ 없음', async ({
  page,
}) => {
  await open(page);
  await page.goto('/salary/plan/current');
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: '이번 달 수입 체크' })).toHaveCount(0);
  await page.goto('/salary');
  await expect(page.getByRole('link', { name: '월 수입 계획 템플릿' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '지난 달 모아보기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /추가/ })).toHaveCount(0);
});

test('날짜 알약(2026-11-19): 지난 사이클이 있으면 ⌄ + 시트로 지난 달 읽기 전용, 없으면 글자만. 새 사이클 한 줄', async ({
  page,
}) => {
  const db = await open(page);
  await page.goto('/salary');
  // 2026-12-18 사용자 결정: 달 이름은 머리 제목이 말한다(“9월 수입 체크”)
  const month = page.getByRole('heading', { level: 1 });
  await expect(month).toHaveText('9월 수입 체크');
  // 지난 달이 하나도 없으면 ⌄·시트 없음
  await expect(page.getByRole('button', { name: '월 수입날 고르기' })).toHaveCount(0);
  // 첫 체크리스트(지난 달 없음)에는 새 사이클 한 줄 없음
  await expect(page.getByText('계획대로 월 수입날 확인 목록을 만들었어요')).toHaveCount(0);
  const cur = db.checklists[0] as Line;
  db.checklists.push({
    ...cur,
    id: 'checklist-0',
    label: '8월 월 수입',
    cycle_start: '2026-08-25',
    cycle_end: '2026-09-24',
    state: 'done',
    pay_check_line: (cur.pay_check_line as Line[]).map((l) => ({
      ...l,
      id: `${String(l.id)}-8`,
      state: 'checked',
      checked_by: chanwoo.id,
      checked_at: '2026-08-26T01:00:00Z',
    })),
  });
  await page.reload();
  const note = page.getByText('9월 계획대로 월 수입날 확인 목록을 만들었어요');
  await expect(note).toBeVisible();
  await axe(page);
  // 달 글씨(⌄) → 시트(이번 달 + 지난 사이클 최근순) → 지난 달 보기(읽기 전용, 한 줄 없음)
  await page.getByRole('button', { name: '월 수입날 고르기' }).click();
  const sheet = page.getByRole('dialog', { name: '월 수입날 고르기' });
  await expect(sheet.getByRole('button', { name: /월 수입$/ })).toHaveText([
    '9월 25일 월 수입',
    '8월 25일 월 수입',
  ]);
  await sheet.getByRole('button', { name: '8월 25일 월 수입' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('8월 수입 체크');
  await expect(note).toHaveCount(0);
  // 지난 달은 늦게 확인하는 보기(축하 상태 아님): 칩·목록이 그대로, 버튼은 모두 비활성
  await expect(page.getByRole('heading', { name: '이번 달도 계획대로!' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '모두 계획대로 됐어요' })).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  // 이번 달로 돌아와 한 줄 닫기
  await page.getByRole('button', { name: '월 수입날 고르기' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '9월 25일 월 수입' }).click();
  await page.locator('.hg-row', { has: note }).getByRole('button', { name: '닫기' }).click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(month).toHaveText('9월 수입 체크');
  await expect(note).toHaveCount(0);
});

test('W-01 저장: 이번 달 체크 안 한 줄은 서버가 맞추고, 체크한 줄은 그대로', async ({ page }) => {
  const db = await open(page);
  mark(linesOf(db)[2], 'checked'); // 고정지출은 이미 체크
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  let sheet = page.getByRole('dialog', { name: '식비 금액' });
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('800000');
  await sheet.getByRole('button', { name: '확인' }).click();
  // 2026-12-16 ‘템플릿 저장 로직’: 줄마다 Toast 없이 초안에만 담기고 저장할 때 하나(‘저장했어요’)
  await expect(page.getByRole('button', { name: '식비 800,000원' })).toBeVisible();
  // 2026-11-26: 시드는 미계획 0원이라 늘리면 막힘(06 3-3), 줄여서 확인
  await page.getByRole('button', { name: '공과금 880,000원' }).click();
  sheet = page.getByRole('dialog', { name: '공과금 금액' });
  await sheet.getByRole('textbox', { name: '공과금 금액' }).fill('800000');
  await sheet.getByRole('button', { name: '확인' }).click();
  await planSaveNow(page);
  // 2026-12-04: 값 수정은 되돌리기 없이 그냥 저장
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  // 아직 확인하지 않은 줄은 서버 sync_checklist가 새 금액으로 맞춤
  expect(
    linesOf(db).find((l) => l.kind === 'custom' && l.name === '식비' && l.state === 'wait')
      ?.planned,
  ).toBe(800_000);
  // 이미 확인한 줄(고정지출)은 그대로
  expect(linesOf(db).find((l) => l.state === 'checked')?.planned).toBe(880_000);
});

test('종이 줄 상태: 확인 칸과 상세 열기를 따로 쓰고, 대기 중인 자동 줄은 직접 체크할 수 없음', async ({
  page,
}) => {
  const db = await open(page);
  const l = linesOf(db);
  mark(l[0], 'checked'); // 청약 완료
  mark(l[1], 'skipped'); // 내 집 마련 건너뜀
  Object.assign(l[2] ?? {}, { auto: true, auto_due: '2026-10-20' }); // 고정지출: 나가는 날 전
  await page.goto('/salary');
  const row = (n: string) => page.locator('.hg-transfer--act', { hasText: n });
  await expect(page.getByRole('checkbox')).toHaveCount(4);
  await expect(row('식비').getByRole('checkbox')).not.toBeChecked();
  // 2026-12-29 사용자 결정 ‘이 목록들에서 › 제거’: 종이 줄에는 꺾쇠가 없다(줄 전체가 시트를 연다)
  await expect(row('식비').locator('.hg-transfer__trail .hg-ico')).toHaveCount(0);
  await expect(goRow(page, '식비')).toBeVisible();
  // 끝남: 점 없이 흐리게 + ✓, 건너뜀: 취소선 + 보조 줄 “건너뜀”
  await expect(row('청약')).toHaveClass(/is-done/);
  await expect(row('청약').getByRole('checkbox')).toBeChecked();
  await expect(row('청약').locator('.hg-transfer__trail .hg-ico')).toHaveCount(0);
  await expect(row('내 집 마련')).toHaveClass(/is-skipped/);
  await expect(row('내 집 마련').locator('.hg-transfer__label')).toHaveCSS(
    'text-decoration-line',
    'line-through',
  );
  await expect(row('내 집 마련').locator('.hg-transfer__meta')).toHaveText('건너뜀');
  // 나가는 날 전 자동 줄: 점·› 없이 보통 글자 + 보조 줄에 날짜, 그래도 누르면 시트
  await expect(row('공과금')).toHaveClass(/is-wait/);
  await expect(row('공과금').getByRole('checkbox')).toHaveCount(0);
  await expect(row('공과금').locator('.hg-transfer__meta')).toHaveText('20일 자동으로 나가요');
  // 체크와 시트 버튼 모두 누르는 칸 44px 이상
  expect(
    (await row('식비').getByRole('checkbox').boundingBox())?.width ?? 0,
  ).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.hg-transfer__action')).toHaveCount(0);
  const box = await goRow(page, '식비').boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  // 키보드 Enter로 시트
  await goRow(page, '식비').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: '식비 880,000원' })).toBeVisible();
  await page.keyboard.press('Escape');
  await axe(page);
});

// 2026-12-14 ADR 0014 결정 4·5(사용자 결정 “마지막 체크 → 안내 → 확인 누르면 광고 후 결산표”):
// 브라우저에는 광고가 없어(브리지 없음) 바로 결산표(W-21)로 간다. 끝낸 이번 사이클이 맨 위에 보인다
test('마지막 체크 → ‘결산표 보기’ → 결산표(W-21)에 이번 달이 맨 위', async ({ page }) => {
  const db = await open(page);
  linesOf(db)
    .slice(0, 4)
    .forEach((l) => mark(l, 'checked'));
  await page.goto('/salary');
  await checkRow(page, '용돈');
  await page
    .getByRole('alertdialog', { name: '이번 달 결산을 마쳤어요' })
    .getByRole('button', { name: '결산표 보기' })
    .click();
  await expect(page).toHaveURL(/\/salary\/archive$/);
  await expect(page.getByRole('heading', { name: '지난 달 모아보기' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^9월/ }).first()).toBeVisible();
});
