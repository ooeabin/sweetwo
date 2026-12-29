import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fillAmount, formQuestion, pickName } from './form';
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
  // 2026-12-07 사용자 결정: 0원은 넣을 수 없음(0원 줄은 확인 목록에 생기지도 않음)
  await fillAmount(page, '매달 얼마씩?', 0);
  await expect(page.getByText('0원보다 큰 금액을 넣어 주세요')).toBeVisible();
  await expect(add).toBeDisabled();
  await fillAmount(page, '매달 얼마씩?', 10000);
  await expect(add).toBeEnabled();
  // 2026-12-16 사용자 결정 “금액 달라지게 보이게 하지 말고 그냥 고정문구로”: 문장에 금액을 넣지 않는다
  await expect(formQuestion(page)).toHaveText('운동 매달 얼마씩 모을까요?');
  await expect(page.locator('.hg-form__val')).toHaveCount(0);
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
  await page.goto('/salary/plan/current');
  // W-01 화면에는 이름 칩이 없음
  await expect(page.getByRole('button', { name: '목돈', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/new\?from=split$/);
  const chips = page.getByRole('group', { name: '이름 고르기' });
  await chips.getByRole('button', { name: '목돈', exact: true }).click();
  await expect(formQuestion(page)).toHaveText('목돈 매달 얼마씩 모을까요?');
  // 2026-12-02: 2단계에는 이름 칸이 없고, ‹로 1단계에 돌아가 ‘직접 정하기’ 시트에서 이름을 넣음
  // (2026-12-16 사용자 결정 “이 영역도 제거하자”로 쌓인 답 줄은 없앴다)
  await expect(page.getByLabel('항목 이름', { exact: true })).toHaveCount(0);
  // 2026-12-28 사용자 제보 ‘아무것도 수정 안 했는데 컨펌이 뜸’: 칩으로 고른 이름만 있고 금액·메모가
  // 비어 있으면 묻지 않고 바로 1단계로(확인창은 금액·메모·직접 친 이름이 있을 때만)
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.getByRole('alertdialog', { name: '그만둘까요?' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 직접 정하기', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: '어떤 저축·투자예요?' });
  await expect(sheet.getByLabel('항목 이름', { exact: true })).toHaveValue('');
  // 2026-12-09 사용자 결정: 치는 동안 ‘비슷한 이름’ 칩은 보이지 않음
  await sheet.getByLabel('항목 이름', { exact: true }).fill('목돈 통장');
  await expect(sheet.getByText('비슷한 이름')).toHaveCount(0);
  await expect(sheet.locator('.hg-chip')).toHaveCount(0);
  await sheet.getByRole('button', { name: '다음' }).click();
  await expect(formQuestion(page)).toHaveText(
    '목돈 통장 매달 얼마씩 모을까요?',
  );
});

// ‘목표 금액 → 기한’ 접힌 줄 검사는 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’로 없앰

test('1단계 칩(2026-12-02 ‘종류만’): 주제 탭 없이 저축·투자 종류 한 줄, 이름은 시트에서', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.goals.length = 0;
  Object.assign(db.space ?? {}, { marriage_status: 'married' });
  await page.goto('/salary/items/new');
  const chips = page.getByRole('group', { name: '이름 고르기' });
  // 주제 탭(결혼·집·가족 …)은 없고 종류 칩만: 무엇을 위해 모으는지는 이름으로 쓴다
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(chips.getByRole('button')).toHaveText([
    '목돈',
    '적금',
    '투자',
    '주식',
    '금',
    '연금',
    // 2026-12-28 사용자 결정: 칩 줄 맨 끝 ‘+ 직접 정하기’(그림 없음)
    '+ 직접 정하기',
  ]);
  // ‘A·B’ 묶음 이름 칩 없음
  await expect(chips.getByRole('button', { name: /·/ })).toHaveCount(0);
  await chips.getByRole('button', { name: '연금', exact: true }).click();
  await expect(formQuestion(page)).toHaveText('연금 매달 얼마씩 모을까요?');
  await axe(page);

  // 직접 정하기 시트: 자리표시는 보기(“예: 여행 자금”)
  // 2026-12-28 사용자 제보 ‘아무것도 수정 안 했는데 컨펌이 뜸’: 칩으로 고른 이름만 있고 금액·메모가
  // 비어 있으면 묻지 않고 바로 1단계로(확인창은 금액·메모·직접 친 이름이 있을 때만)
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.getByRole('alertdialog', { name: '그만둘까요?' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 직접 정하기', exact: true }).click();
  const sheet2 = page.getByRole('dialog', { name: '어떤 저축·투자예요?' });
  await expect(sheet2.getByLabel('항목 이름', { exact: true })).toHaveAttribute(
    'placeholder',
    '예: 여행 자금',
  );
  const field = sheet2.getByLabel('항목 이름', { exact: true });
  const next = sheet2.getByRole('button', { name: '다음' });
  // 2026-12-09: 종류 칩 이름과 완전히 같은 이름은 ‘다음’을 막고 칸 아래 “이미 있는 항목이에요”(앞뒤 공백은 빼고 봄)
  await field.fill(' 적금 ');
  await expect(sheet2.getByText('이미 있는 항목이에요')).toBeVisible();
  await expect(next).toBeDisabled();
  await field.fill('금');
  await expect(sheet2.getByText('이미 있는 항목이에요')).toBeVisible();
  await expect(next).toBeDisabled();
  // 칩 이름이 든 다른 이름은 그대로 넘어감(비슷한 이름 칩도 없음)
  await field.fill('금 투자');
  await expect(sheet2.getByText('이미 있는 항목이에요')).toHaveCount(0);
  await expect(sheet2.locator('.hg-chip')).toHaveCount(0);
  await expect(next).toBeEnabled();
  await field.fill('제주 여행');
  await sheet2.getByRole('button', { name: '다음' }).click();
  await expect(formQuestion(page)).toHaveText(
    '제주 여행 매달 얼마씩 모을까요?',
  );
});

// 2026-12-16 사용자 결정 “추가하기 화면에서 뭔가 입력하고 뒤로가기 누르면 컨펌창 뜨기, 컨펌하고 뒤로가면
// 데이터 초기화” + “되살리라고 한 뒤로가기 확인창은 2/2에서 1/2로 가는 거임”
// + “2/2에서 입력된 금액이 있는 상태에서 x 버튼 눌리는 경우도 컨펌창 필요함”
test('머리 ✕·‹ 그만두기: 2/2에서 입력한 게 있으면 묻고, 그만두면 입력을 버린다', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 들어온 곳(W-01)으로 돌아가는지 보려고 W-01에서 엶
  const openAdd = async () => {
    await page.goto('/salary/plan/current');
    await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
    await expect(page).toHaveURL(/\/salary\/items\/new/);
  };
  await openAdd();
  // 아무것도 안 골랐으면(1단계) 바로 닫힘
  await page.getByRole('button', { name: '그만두기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  // 2단계에서 금액까지 넣었으면 ✕도 묻는다: ‘이어서 쓸게요’면 그대로
  await openAdd();
  await page.getByRole('button', { name: '적금', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '그만두기' }).click();
  const ask = page.getByRole('alertdialog', { name: '그만둘까요?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: '이어서 쓸게요' }).click();
  await expect(formQuestion(page)).toHaveText('적금 매달 얼마씩 모을까요?');
  // ‘그만둘게요’면 닫히고 기기에 둔 입력도 지운다
  await page.getByRole('button', { name: '그만두기' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '그만둘게요' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await page.goto('/salary/items/new');
  await expect(page.getByText('1/2')).toBeVisible();
  await expect(page.getByRole('button', { name: '적금', exact: true })).not.toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // ‹로 2/2 → 1/2도 같은 확인창이고, 그만두면 고른 이름까지 지워진 1단계
  await openAdd();
  await page.getByRole('button', { name: '적금', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '뒤로' }).click();
  await page
    .getByRole('alertdialog', { name: '그만둘까요?' })
    .getByRole('button', { name: '그만둘게요' })
    .click();
  await expect(page.getByText('1/2')).toBeVisible();
});

// 2026-12-29 사용자 결정 ‘추가 화면 단계 표시’(W-11·W-01e 공통, FormScreen.md ‘스테퍼’):
// ① 머리 아래 따로 있던 ‘1/2’ 줄을 없애고 단계 글자를 첫 질문 줄 오른쪽에 둔다
// ② 2단계는 위에 고른 항목 이름만 작게 회색(15 slate) + 오른쪽 ‘2/2’, 그 아래 묻는 말만 크게(22)
test('단계 글자는 질문 줄 오른쪽, 2단계는 고른 이름 작게 + 묻는 말 크게(2026-12-29)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary/items/new');
  const q1 = page.locator('.hg-form__sec').first().locator('.hg-form__q');
  await expect(q1).toBeVisible();
  // ① 머리 아래 단계 줄 없음, ‘1/2’는 질문 줄 안 오른쪽 보조 자리
  await expect(page.locator('.hg-form__stephead')).toHaveCount(0);
  const step1 = q1.locator('.hg-form__aside .hg-form__step');
  await expect(step1).toHaveText('1/2');
  await expect(step1).toHaveAttribute('aria-label', '2단계 중 1단계');
  // 질문과 단계 글자가 한 줄(세로로 겹침), 질문은 17
  const sameRow = async (a: ReturnType<typeof page.locator>, b: ReturnType<typeof page.locator>) => {
    const [ra, rb] = await Promise.all([a.boundingBox(), b.boundingBox()]);
    if (!ra || !rb) return false;
    return ra.y < rb.y + rb.height && rb.y < ra.y + ra.height;
  };
  expect(await sameRow(q1.locator('.hg-form__qtitle'), step1)).toBe(true);
  await expect(q1.locator('.hg-form__qtitle')).toHaveCSS('font-size', '17px');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  // ② 2단계: 머리 아래 단계 줄 없음, 첫 줄 = 고른 이름(작게 회색) + 같은 줄 오른쪽 ‘2/2’, 아래 큰 질문
  await expect(page.locator('.hg-form__stephead')).toHaveCount(0);
  const q2 = page.locator('.hg-form__sec').first().locator('.hg-form__q');
  const step2 = q2.locator('.hg-form__aside .hg-form__step');
  await expect(step2).toHaveText('2/2');
  const lead = q2.locator('.hg-form__qlead');
  await expect(lead).toHaveText('적금');
  await expect(lead).toHaveCSS('font-size', '15px');
  const slate = await page.evaluate(() => {
    const el = document.createElement('span');
    el.style.color = 'var(--slate)';
    document.body.append(el);
    const c = getComputedStyle(el).color;
    el.remove();
    return c;
  });
  await expect(lead).toHaveCSS('color', slate);
  expect(await sameRow(lead, step2)).toBe(true);
  const ask = q2.locator('.hg-form__qline').last();
  await expect(ask).toHaveText('매달 얼마씩 모을까요?');
  await expect(ask).toHaveCSS('font-size', '22px');
  // 문장 전체는 그대로(이름 + 묻는 말), 머리 아래 첫 내용은 24
  await expect(formQuestion(page)).toHaveText('적금 매달 얼마씩 모을까요?');
  expect(
    await page.evaluate(() => {
      const head = document.querySelector('.hg-pagehead') as HTMLElement;
      const sec = document.querySelector('.hg-form__sec') as HTMLElement;
      return Math.round(sec.getBoundingClientRect().top - head.getBoundingClientRect().bottom);
    }),
  ).toBe(24);
  await axe(page);
});

test('종류를 모두 넣었으면 칩 자리에 안내 한 줄(2026-12-17 사용자 결정)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 종류 칩 6개를 모두 쓰고 있는 상태로 둔다
  const [base] = db.goals;
  const sp = db.splits[0];
  if (!base || !sp) throw new Error('시드 저축·투자가 없음');
  db.goals.length = 0;
  // 종류 6개를 이번 달 템플릿 줄로 모두 쓰고 있는 상태(칩은 ‘이 템플릿에 든 줄’만 보고 뺀다, 2026-12-17)
  sp.split_line = ['목돈', '적금', '투자', '주식', '금', '연금'].map((name, i) => {
    db.goals.push({ ...base, id: `goal-kind-${i}`, name, closed_at: null, deleted_at: null });
    return {
      id: `line-kind-${i}`,
      split_id: sp.id,
      kind: 'saving',
      goal_id: `goal-kind-${i}`,
      user_id: null,
      name: null,
      amount: 10_000,
      sort: i,
      category: null,
    };
  });
  await page.goto('/salary/items/new');
  const chips = page.getByRole('group', { name: '이름 고르기' });
  await expect(chips.getByRole('button')).toHaveCount(0);
  await expect(page.getByText('준비된 항목이 모두 추가되었어요.')).toBeVisible();
  await expect(page.getByText('‘직접 정하기’로 새로운 항목을 추가해 보세요.')).toBeVisible();
  // ‘직접 정하기’는 그대로 있어 길이 막히지 않는다
  await expect(page.getByRole('button', { name: '직접 정하기' })).toBeVisible();
  await axe(page);
});

test('초안에 담은 저축·투자 이름도 칩에서 바로 빠짐(2026-12-17 사용자 제보)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.goals.length = 0;
  Object.assign(db.me, { monthly_income: 5_000_000 });
  // 템플릿 초안에 ‘적금’ 줄을 담는다(서버에는 아직 없음, 2026-12-16 ‘템플릿 저장 로직’)
  await page.goto('/salary/plan/current');
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await page
    .getByRole('group', { name: '이름 고르기' })
    .getByRole('button', { name: '적금', exact: true })
    .click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('button', { name: /적금 100,000원/ })).toBeVisible();
  // 다시 추가하러 가면 ‘적금’ 칩은 없다(저장 전이라도)
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  const chips = page.getByRole('group', { name: '이름 고르기' });
  await expect(chips.getByRole('button', { name: '목돈', exact: true })).toBeVisible();
  await expect(chips.getByRole('button', { name: '적금', exact: true })).toHaveCount(0);
  // 그 줄을 지우면 칩이 다시 보인다(2026-12-17 사용자 결정 “항목 지웠을 때는 다시 보여야지”)
  await page.goBack();
  await page.getByRole('button', { name: /적금 100,000원/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await page.getByRole('button', { name: /항목 지우기$/ }).click();
  await page
    .getByRole('alertdialog', { name: '적금을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page.getByRole('button', { name: /적금 100,000원/ })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(chips.getByRole('button', { name: '적금', exact: true })).toBeVisible();
});

test('다른 템플릿에만 있는 항목은 그대로 넣을 수 있음(2026-12-17 사용자 결정)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.me, { monthly_income: 5_000_000 });
  const sp = db.splits[0];
  const [base] = db.goals;
  if (!sp || !base) throw new Error('seed');
  // ‘적금’ 항목은 다른 템플릿에만 줄이 있다(이번 달 템플릿에는 없음)
  // 이번 달 템플릿에서는 빠져 있고(off) 다른 템플릿에만 줄이 있는 항목
  db.goals.push({
    ...base,
    id: 'goal-save',
    name: '적금',
    closed_at: null,
    deleted_at: null,
    off: { [sp.id]: true },
  });
  db.splits.push({
    ...sp,
    id: 'split-other',
    name: '다른 템플릿',
    is_active: false,
    split_line: [
      {
        id: 'line-other',
        split_id: 'split-other',
        kind: 'saving',
        goal_id: 'goal-save',
        user_id: null,
        name: null,
        amount: 100_000,
        sort: 0,
        category: null,
      },
    ],
  });
  await page.goto('/salary/items/new');
  const chips = page.getByRole('group', { name: '이름 고르기' });
  // 다른 템플릿에서 쓰는 항목이어도 칩은 그대로 보인다
  await chips.getByRole('button', { name: '적금', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 200000);
  await page.getByRole('button', { name: '추가하기' }).click();
  // ‘이미 있는 이름이에요’ 없이 이번 달 템플릿에 줄이 생긴다(항목은 새로 만들지 않음)
  await expect(page.getByText('이미 있는 이름이에요')).toHaveCount(0);
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: /적금 매달 200,000원/ })).toBeVisible();
  expect(db.goals.filter((g) => g.name === '적금' && !g.deleted_at)).toHaveLength(1);
});

test('이미 있는 이름은 막음(2026-12-16): 같은 이름을 또 만들면 모은 금액이 갈라진다', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 시드는 미계획 0원이라 새 줄이 월 수입을 넘어 막힌다(06 3-3). 월 수입을 올려 둔다
  Object.assign(db.me, { monthly_income: 5_000_000 });
  // 시드에 있는 ‘같이’ 저축·투자 이름 하나를 그대로 다시 만들어 본다
  const taken = String(
    db.goals.find((g) => !g.deleted_at && !g.closed_at && (g.owner_user_id ?? null) === null)
      ?.name ?? '',
  );
  expect(taken).not.toBe('');
  await page.goto('/salary/items/new');
  // 2026-12-17: 이 템플릿에 이미 있는 이름은 ‘직접 정하기’ 이름 칸에서 바로 막는다(칩은 숨어 있음)
  const before = db.goals.length;
  await page.getByRole('button', { name: '직접 정하기' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('항목 이름', { exact: true }).fill(taken);
  await expect(dlg.getByText('이미 있는 이름이에요')).toBeVisible();
  await expect(dlg.getByRole('button', { name: '다음' })).toBeDisabled();
  expect(db.goals.length).toBe(before);
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  // 다른 이름이면 만들어진다
  await page.goto('/salary/items/new');
  await pickName(page, '비상금');
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
});
