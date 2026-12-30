import { expectAmount, fillAmount, formQuestion, pickName } from './form';
import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, mockOnboarding, seed } from './mocks';

// 저금 항목(20 W-10·W-10a, ADR 0007): 월급 탭 저축·투자 줄 = 이름 + 매달 모을 금액.
// 모은 금액 = 확인한 저금 줄 합 ± 바로잡기.
// 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 목표 금액·기한·이미 모은 금액과 달성 생태계
// (W-12 축하·W-12a 달성 뒤 선택·W-12b 다음 저축·투자·달성 알림)는 모두 없앴다.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

test('W-02 저금 줄과 W-10 상세(매달 금액)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary');
  await expect(page.locator('.hg-transfer', { hasText: '내 집 마련' })).not.toContainText(
    '저축·투자',
  ); // 2026-11-23 종류 글자 없앰
  await axe(page);
  // 2026-12-18 사용자 결정 “상세 보기 제거”: 체크리스트 시트에서 항목 상세로 가지 않는다(템플릿에서만)
  await page.locator('.hg-transfer__open', { hasText: '내 집 마련' }).click();
  await expect(page.getByRole('button', { name: '상세 보기' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/salary/items/goal-h');
  await expect(page.getByRole('heading', { name: '내 집 마련' })).toBeVisible();
  // 2026-12-17 사용자 결정(한 줄로 합쳐 축약, 괄호, 프로필 사진 없음): “만든 사람 | 찬우 (10/1)”
  const info = page.getByRole('region', { name: '정보' });
  await expect(info.locator('.hg-fdinfo')).toHaveCount(1);
  await expect(info.locator('.hg-fdinfo')).toContainText('만든 사람');
  await expect(info.locator('.hg-fdinfo')).toContainText('찬우');
  // 2026-12-17: 접힌 줄은 메모 하나뿐(목표 금액·기한·이미 모은 금액·모은 금액·‘자세히 보기’ 모두 없앰)
  const folds = page.locator('.hg-form__fold');
  await expect(folds.filter({ hasText: '목표 금액' })).toHaveCount(0);
  await expect(folds.filter({ hasText: '기한' })).toHaveCount(0);
  await expect(folds.filter({ hasText: '모은 금액' })).toHaveCount(0);
  await expect(folds).toHaveCount(1);
  await expect(folds.filter({ hasText: '메모' })).toBeVisible();
  await expect(page.getByRole('button', { name: '자세히 보기' })).toHaveCount(0);
  await expectAmount(page, '매달 얼마씩?', '950,000');
  await axe(page);
});

test('W-11 저금 항목 추가: 이름 → 매달 → W-10, 월 수입 계획 저금 줄과 이번 달 체크리스트', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-11-26: 월급을 넘는 매달 금액은 입력에서 막힘(06 3-3). 시드는 미계획 0원이라 월급을 늘려 둠
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await page.goto('/salary/items/new');
  // 2026-12-02 스테퍼: 1단계는 ‘어떤 저축·투자예요?’ 하나만(요약 문장·주 버튼 없음), 저축·투자 종류 칩
  await expect(page.getByText('1/2')).toBeVisible();
  await expect(formQuestion(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '추가하기' })).toHaveCount(0);
  // 2026-12-02 ‘종류만’: 주제 탭 없이 종류 칩 한 줄(무엇을 위해 모으는지는 ‘직접 정하기’ 시트에서 이름으로)
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.getByRole('group', { name: '이름 고르기' }).getByRole('button')).toHaveText([
    '목돈',
    '적금',
    '투자',
    '주식',
    '금',
    '연금',
    // 2026-12-28 사용자 결정: 칩 줄 맨 끝 ‘+ 직접 정하기’(그림 없음)
    '+ 직접 정하기',
  ]);
  await axe(page);
  await page.getByRole('button', { name: '적금', exact: true }).click();
  // 2단계: 요약 문장 + 1단계에서 고른 답이 위에 쌓임(누르면 다시 고르기)
  const hero = formQuestion(page);
  await expect(hero).toHaveText('적금 매달 얼마씩 모을까요?');
  await expect(page.getByText('2/2')).toBeVisible();
  await axe(page);
  // ‹ → 1단계 → ‘직접 정하기’ 시트로 이름 바꾸기
  // (2026-12-16 사용자 결정 “이 영역도 제거하자”로 쌓인 답 줄은 없앴다)
  // 2026-12-28 사용자 제보 ‘아무것도 수정 안 했는데 컨펌이 뜸’: 칩으로 고른 이름만 있으면 묻지 않는다
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.getByRole('alertdialog', { name: '그만둘까요?' })).toHaveCount(0);
  await pickName(page, '제주 여행');
  await expect(hero).toHaveText('제주 여행 매달 얼마씩 모을까요?');
  // 처음 값은 빈 칸(미계획 금액 전부를 채우지 않음, 2026-11-09), 필수가 비면 ‘추가하기’ 비활성.
  // 2026-12-16 사용자 결정 “미계획 금액은 빼자”: 질문 줄 오른쪽 보조는 없앰
  await expect(page.getByRole('button', { name: '추가하기' })).toBeDisabled();
  await expect(page.getByText(/^미계획 금액/)).toHaveCount(0);
  // 2026-12-02 사용자 결정: 빠른 칩은 누를 때마다 더함(30만 + 10만 = 40만)
  await page.getByRole('button', { name: '+30만' }).click();
  await page.getByRole('button', { name: '+10만' }).click();
  await expect(hero).toHaveText('제주 여행 매달 얼마씩 모을까요?');
  // 2026-11-24: 빠른 금액 칩은 고른 표시·aria-pressed 없음
  await expect(page.getByRole('button', { name: '+10만' })).not.toHaveAttribute(
    'aria-pressed',
    /.*/,
  );
  await expect(page.locator('.hg-quick .is-selected')).toHaveCount(0);
  await fillAmount(page, '매달 얼마씩?', 200000);
  await expect(hero).toHaveText('제주 여행 매달 얼마씩 모을까요?');
  await expect(page.getByRole('button', { name: '추가하기' })).toBeEnabled();
  // 2026-12-02 자동 줄 없앰: ‘어떻게 챙겨요?’ 고르기 자체가 없음(모든 줄을 사람이 확인)
  await expect(page.getByRole('radio')).toHaveCount(0);
  // 2026-12-17: 접힌 줄은 메모 하나뿐(목표 금액·기한·이미 모은 금액은 없앰)
  await expect(page.getByRole('button', { name: /^기한,/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^목표 금액,/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^이미 모은 금액,/ })).toHaveCount(0);
  await page.getByRole('button', { name: '추가하기' }).click();
  // 끝나면 미합류는 초대 시트(20 W-11 고친 점)
  // 2026-11-18: 만들면 W-01 월급 계획 템플릿 ‘저축·투자’ 묶음으로: 새 줄 강조 + Toast, 초대 물음은 거기서
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
  await expect(page.getByText('월 수입 계획에 넣었어요')).toBeVisible();
  await expect(page.locator('.hg-receipt__row.is-new')).toContainText('제주 여행');
  await expect(page.locator('.hg-receipt__row.is-new')).toContainText('200,000원');
  // 2026-12-07 ADR 0013: 둘이 쓰는 중이라 초대 물음 시트는 열리지 않는다
  // 줄을 누르면 금액 시트 → ‘저축·투자 보기’로 W-10 상세(2026-12-04 사용자 제보: 지출 줄과 같은 길)
  await page.getByRole('button', { name: /^제주 여행/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: '제주 여행' })).toBeVisible();
  const g = db.goals.find((x) => x.name === '제주 여행');
  // 2026-11-30 ADR 0011: 기본 ‘같이’(주인 없음)
  expect(g).toMatchObject({ owner_user_id: null });
  const line = db.splits[0]?.split_line.find((l) => l.goal_id === g?.id);
  expect(line?.amount).toBe(200_000);
  // 이번 사이클 체크리스트에도 줄
  const lines = db.checklists[0]?.pay_check_line as Record<string, unknown>[];
  expect(lines.find((l) => l.goal_id === g?.id)?.planned).toBe(200_000);

  // 이름 + 매달 금액만으로 바로 저장
  await page.goto('/salary/items/new');
  await pickName(page, '적금', true);
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: /^적금/ })).toBeVisible();
  expect(db.goals.find((x) => x.name === '적금')?.target_amount ?? null).toBeNull();
});

test('W-11 빠른 금액 칩은 고른 표시 없음, 좁은 창은 금액 칸을 누르면 키패드 시트(2026-11-23)', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary/items/new');
  await page.getByRole('button', { name: '적금', exact: true }).click();
  const chip = page.getByRole('button', { name: '+30만' });
  await chip.click();
  // 2026-11-24: 눌러도 고른 표시(오렌지 테두리·aria-pressed) 없이 늘 회색
  await expect(chip).not.toHaveAttribute('aria-pressed', /.*/);
  expect(await chip.evaluate((e) => getComputedStyle(e).boxShadow)).toBe('none');
  if (info.project.name !== 'narrow') return;
  // 좁은 창: 화면 안에는 키패드가 없고, 금액 칸을 누르면 시트로 올라옴. 첫 숫자가 미리 채운 값을 덮어씀
  await expect(page.getByLabel('숫자 키패드')).toHaveCount(0);
  await page.getByRole('button', { name: /^매달 얼마씩\?,/ }).click();
  await expect(page.getByLabel('숫자 키패드')).toHaveCount(1);
  for (const k of ['5', '00', '00'])
    await page.getByRole('button', { name: k, exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('매달 얼마씩?')).toHaveValue('50,000');
  await axe(page);
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await expect(formQuestion(page)).toHaveText(
    '적금 매달 얼마씩 모을까요?',
  );
});

test('W-10a 고치기: 이름 바로 저장, 메모 시트, 항목 지우기는 확인창 뒤 휴지통', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  // 2026-12-16 사용자 결정으로 W-10 ⋯(이름 바꾸기)는 없앰. W-10a 이름 화면 자체는 주소로 그대로 연다
  await page.goto('/salary/items/goal-h/edit/name');
  await page.getByRole('textbox').first().fill('우리 집');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('이름을 바꿨어요')).toBeVisible();
  await expect(page.getByRole('heading', { name: '우리 집' })).toBeVisible();
  expect(home.name).toBe('우리 집');

  // 2026-12-17 사용자 결정: 메모는 다른 화면이 아니라 바텀 시트, ‘확인’에서 항목에 바로 저장
  await page.getByRole('button', { name: /^메모,/ }).click();
  const sheet = page.getByRole('dialog', { name: '메모' });
  await sheet.getByRole('textbox', { name: '메모' }).fill('계약금 준비');
  await sheet.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
  await expect(page.getByRole('button', { name: '메모, 계약금 준비' })).toBeVisible();
  expect(home.memo).toBe('계약금 준비');

  await page.goto('/salary/items/goal-h');
  // 2026-12-04 사용자 결정: 지우기는 ⋯가 아니라 화면 맨 아래 빨간 글자 버튼 + 확인창
  await page.getByRole('button', { name: /항목 지우기$/ }).click();
  const del = page.getByRole('alertdialog', { name: '우리 집을 지울까요?' });
  await expect(del.getByText('휴지통에서 30일 안에 되살릴 수 있어요')).toBeVisible();
  await del.getByRole('button', { name: '지울게요' }).click();
  await expect(page.locator('.hg-toast')).toContainText('휴지통으로 옮겼어요');
  await expect(page).toHaveURL(/\/salary\/plan\//);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  expect(home.deleted_at).toBeTruthy();
});

// 달성 축하(W-12)·달성 되돌리기·달성 뒤 선택(W-12a) 검사는 2026-12-17 사용자 결정
// ‘목표 금액·이미 모은 금액 없애기’로 그 기능과 함께 없앴다

test('파트너 저금 항목도 누구나 고침(ADR 0015), S-13에는 저금마다 공개 없음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_500_000,
    payday: 10,
    payday_last: false,
    allowance: 500_000,
  };
  const base = db.goals.find((g) => g.id === 'goal-h') as Record<string, unknown>;
  db.goals.push(
    {
      ...base,
      id: 'goal-y',
      name: '예빈 카메라',
      priority: 2,
      owner_user_id: 'yebin',
      created_by: 'yebin',
      visibility: 'amount',
    },
    {
      ...base,
      id: 'goal-c',
      name: '찬우 자전거',
      priority: 3,
      owner_user_id: chanwoo.id,
      visibility: 'all',
    },
  );
  await page.goto('/salary/items/goal-y');
  // ADR 0015: 파트너 저금도 누구나 고친다 — ‘보기만’ 안내·자물쇠 없이 고치는 줄이 보인다
  // (이름 가리기 ‘개인 저축·투자’는 공개 범위 목(mock)이 그대로 둔 별개 표시).
  // W-10 ⋯ 메뉴는 2026-12-16 사용자 결정으로 없앴으므로 고칠 수 있는 줄로 본다
  await expect(page.getByText('예빈님 몫이에요. 보기만 할 수 있어요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '더보기' })).toHaveCount(0);
  await expect(page.locator('.hg-form__fold', { hasText: '메모' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /항목 지우기$/ })).toBeVisible();

  // 저금마다 공개는 없앰(2026-11-13), S-13 ① 내 월급 계획 공개도 없앰(2026-11-30 ADR 0011).
  // S-13 화면은 2026-12-30 ‘순위 개인 동의’로 없어 옛 주소는 설정 홈으로
  await page.goto('/settings/visibility');
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('button', { name: /^보이는 범위/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /찬우 자전거/ })).toHaveCount(0);
  await axe(page);
});

test('충돌 선택(30 동기화 2장): 파트너가 1분 안에 같은 칸을 바꿨으면 “어느 쪽으로 할까요?”', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  if (db.space) db.space.partner_nickname = '예빈';
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  // 2026-12-17: 저축·투자에서 고치는 값은 이름(목표 금액·기한은 없앰)
  await page.goto('/salary/items/goal-h/edit/name');
  await expect(page.getByRole('textbox').first()).toBeVisible();
  // 화면을 연 뒤 파트너가 30초 전에 ‘예빈 집’으로 바꿈
  Object.assign(home, {
    name: '예빈 집',
    updated_by: 'yebin-id',
    updated_at: new Date(NOW.getTime() - 30_000).toISOString(),
  });
  await page.getByRole('textbox').first().fill('우리 집');
  await page.getByRole('button', { name: '저장하기' }).click();
  const choice = page.getByRole('group', { name: '어느 쪽으로 할까요?' });
  await expect(choice).toContainText('예빈님이 방금 이 값을 바꿨어요');
  await expect(choice.getByRole('button', { name: /내 값/ })).toContainText('우리 집');
  await expect(choice.getByRole('button', { name: /예빈님 값/ })).toContainText('예빈 집');
  expect(home.name).toBe('예빈 집');
  await choice.getByRole('button', { name: /내 값/ }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
  expect(home.name).toBe('우리 집');
});
