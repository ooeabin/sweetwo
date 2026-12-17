import { expectAmount, fillAmount, foldAmount, formQuestion, pickName } from './form';
import { pickYearMonth } from './wheel';
import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { chanwoo, mockOnboarding, seed } from './mocks';
import { checkRow, uncheckRow } from './w02-row';

// 저금 항목(20 W-10~W-12, ADR 0007): 목표 탭 없이 월급 탭 저금 줄이 목표 금액(+ 기한)을 가짐.
// 모은 금액 = 체크한 저금 합. 달성하면 축하 1회 → ‘계속 모을게요’ / ‘그만할게요’.
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

test('W-02 저금 줄 진행, 시트 ‘저금 보기’ → W-10 상세(목표 금액, 기한, 월 필요액, 매달)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/salary');
  // 2026-11-19: W-02 줄에는 목표 금액 진행 보조 줄이 없음(종류 한 줄만). 시트 ‘저축·투자 보기’ → W-10
  await expect(page.getByText('0원 / 150,000,000원')).toHaveCount(0);
  await expect(page.locator('.hg-transfer', { hasText: '내 집 마련' })).not.toContainText(
    '저축·투자',
  ); // 2026-11-23 종류 글자 없앰
  await axe(page);
  await page.locator('.hg-transfer__open', { hasText: '내 집 마련' }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);

  await page.goto('/salary/items/goal-h');
  await expect(page.getByRole('heading', { name: '내 집 마련' })).toBeVisible();
  // 2026-11-23: 정보 ‘만든 날’ 아래 ‘만든 사람’(본인이면 내 닉네임, 2026-12-01 예전 “나”, 합류 전에도)
  const info = page.getByRole('region', { name: '정보' });
  await expect(info.locator('.hg-fdinfo').nth(0)).toContainText('만든 날');
  await expect(info.locator('.hg-fdinfo').nth(1)).toContainText('만든 사람');
  await expect(info.locator('.hg-fdinfo').nth(1)).toContainText('찬우');
  // 2026-12-04 사용자 결정 ‘상세는 추가 화면처럼’: 모은 금액 머리·이번 달 줄·모은 내역은 없앰.
  // 매달 금액은 화면에서 바로 고치는 칸, 나머지는 접힌 줄(목표 금액·기한·이미 모은 금액·메모)
  await expect(page.getByRole('region', { name: '모은 금액' })).toHaveCount(0);
  await expect(page.locator('.hg-w10now')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '모은 내역' })).toHaveCount(0);
  const folds = page.locator('.hg-form__fold');
  await expect(folds.filter({ hasText: '목표 금액' })).toContainText('150,000,000원');
  await expect(folds.filter({ hasText: '기한' })).toContainText('2031년 10월');
  await expect(folds.filter({ hasText: '이미 모은 금액' })).toBeVisible();
  await expectAmount(page, '매달 얼마씩?', '950,000');
  await expect(page.locator('#w-10-more')).toHaveCount(0);
  await page.getByRole('button', { name: '자세히 보기' }).click();
  await expect(page.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#w-10-more')).toContainText('매달');
  await axe(page);

  // 목표 금액이 없는 항목: 진행 대신 ‘목표 금액 정하기’
  await page.goto('/salary/items/goal-e');
  await expect(page.getByRole('heading', { name: '청약' })).toBeVisible();
  // 2026-12-04: ‘아직 목표 금액이 없어요’ 머리는 없앴고 접힌 줄이 ‘정하기 ›’
  await page.locator('.hg-form__fold', { hasText: '목표 금액' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-e\/edit\/amount\?first=1$/);
  await page.getByRole('textbox').first().fill('5000000');
  await page.getByRole('button', { name: '저장하기' }).click();
  // 처음 정하면 기한으로 이어짐
  await expect(page).toHaveURL(/\/salary\/items\/goal-e\/edit\/deadline\?first=1$/);
  expect(db.goals.find((g) => g.id === 'goal-e')?.target_amount).toBe(5_000_000);
});

test('W-11 저금 항목 추가: 이름 → 매달 → 목표 금액 → 기한 → W-10, 월 수입 계획 저금 줄과 이번 달 체크리스트', async ({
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
  // 2026-12-16 사용자 결정: 2/2 → 1/2은 입력한 게 있으면 확인창(‘그만둘게요’면 입력을 버리고 1단계로)
  await page.getByRole('button', { name: '뒤로' }).click();
  await page
    .getByRole('alertdialog', { name: '그만둘까요?' })
    .getByRole('button', { name: '그만둘게요' })
    .click();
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
  // 선택 항목은 접힌 줄: 목표 금액을 정해야 기한 줄이 나타남
  await expect(page.getByRole('button', { name: /^기한,/ })).toHaveCount(0);
  await foldAmount(page, '목표 금액', 2000000);
  await page.getByRole('button', { name: /^기한,/ }).click();
  // 처음 값 = 1년 뒤(2027년 10월, 13개월) → 200만 ÷ 13 = 16만(올림), 매달 20만이면 늦지 않음
  await expect(page.getByText(/기한까지 둘이 매달 160,000원이면 돼요/)).toBeVisible();
  await expect(page.getByText(/지금 속도면/)).toHaveCount(0);
  // 2027년 6월(9개월) → 23만 > 20만 → 10개월째 2027년 7월, 1개월 늦어요
  await pickYearMonth(page, 2027, 6, /^기한, \d{4}년/);
  await expect(page.getByText(/기한까지 둘이 매달 230,000원이면 돼요/)).toBeVisible();
  await expect(page.getByText('지금 속도면 2027년 7월에 다 모아요')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await expect(page.getByRole('button', { name: /^기한,/ })).toContainText('2027년 6월');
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
  // W-10: 늦어지는 사실 한 줄 + 할 일(2026-11-09)
  await page.getByRole('button', { name: '자세히 보기' }).click();
  await expect(page.locator('#w-10-more')).toContainText('지금 속도면 2027년 7월에 다 모아요');
  await expect(page.locator('.hg-form__fold', { hasText: '기한' })).toBeVisible();
  await page.getByRole('button', { name: '매달 금액 바꾸기' }).click();
  // 2026-11-09 영수증: W-01 ‘계획’에서 이 저금 줄 금액 시트를 연 채(미계획 금액을 같이 봄)
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  await expect(page.getByRole('dialog', { name: '제주 여행 금액' })).toBeVisible();
  await page.goBack();
  const g = db.goals.find((x) => x.name === '제주 여행');
  expect(g).toMatchObject({
    target_amount: 2_000_000,
    deadline: '2027-06-01',
    // 2026-11-30 ADR 0011: 기본 ‘같이’(주인 없음)
    owner_user_id: null,
  });
  const line = db.splits[0]?.split_line.find((l) => l.goal_id === g?.id);
  expect(line?.amount).toBe(200_000);
  // 이번 사이클 체크리스트에도 줄
  const lines = db.checklists[0]?.pay_check_line as Record<string, unknown>[];
  expect(lines.find((l) => l.goal_id === g?.id)?.planned).toBe(200_000);

  // 선택 줄을 안 정하면 목표 금액 없이 바로 저장
  await page.goto('/salary/items/new');
  await pickName(page, '적금', true);
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: /^적금/ })).toBeVisible();
  expect(db.goals.find((x) => x.name === '적금')?.target_amount).toBeNull();

  // 휠을 건드리지 않고 기한 시트를 ‘확인’하면 기한 = 1년 뒤(20 W-11d, 다음 달로 잡히던 것 고침)
  await page.goto('/salary/items/new');
  await pickName(page, '노트북');
  await page.getByRole('button', { name: '+50만' }).click();
  await foldAmount(page, '목표 금액', 1500000);
  await page.getByRole('button', { name: /^기한,/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: /^노트북/ })).toBeVisible();
  expect(db.goals.find((x) => x.name === '노트북')).toMatchObject({ deadline: '2027-10-01' });
  expect(
    db.splits[0]?.split_line.find(
      (l) => l.goal_id === db.goals.find((x) => x.name === '노트북')?.id,
    )?.amount,
  ).toBe(500_000);
});

test('W-11c 이미 모은 금액(2026-11-09): 만들 때만, 목표 금액보다 적게, 모은 금액 = 시작값 + 체크, 저금 내역 맨 아래', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-11-26: 월급을 넘는 매달 금액은 입력에서 막힘(06 3-3). 시드는 미계획 0원이라 월급을 늘려 둠
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await page.goto('/salary/items/new');
  await pickName(page, '결혼 비용');
  await page.getByRole('button', { name: '+30만' }).click();
  await foldAmount(page, '목표 금액', 30000000);
  // 이미 모은 금액 접힌 줄: 목표 금액 이상이면 막음
  await page.getByRole('button', { name: /^이미 모은 금액,/ }).click();
  const dlg = page.getByRole('dialog', { name: '이미 모은 금액' });
  await dlg.getByLabel('이미 모은 금액', { exact: true }).fill('30000000');
  await expect(dlg.getByText('목표 금액보다 적게 넣어 주세요')).toBeVisible();
  await expect(dlg.getByRole('button', { name: '확인' })).toBeDisabled();
  await dlg.getByLabel('이미 모은 금액', { exact: true }).fill('20000000');
  await expect(dlg.getByText('목표 금액보다 적게 넣어 주세요')).toHaveCount(0);
  await axe(page);
  await dlg.getByRole('button', { name: '확인' }).click();
  // 월 필요액은 남은 1,000만 기준: 1년 뒤(13개월) → 77만(올림)
  await page.getByRole('button', { name: /^기한,/ }).click();
  await expect(page.getByText(/기한까지 둘이 매달 770,000원이면 돼요/)).toBeVisible();
  // 시트를 ‘확인’ 없이 닫으면 기한은 안 정함
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^기한,/ })).toContainText('정하기');
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: /^결혼 비용/ })).toBeVisible();
  // 묶음 줄에도 모은 금액·진행이 보이고, 줄을 누르면 금액 시트 → ‘저축·투자 보기’로 W-10
  await expect(page.getByText('목표 금액의 66%')).toBeVisible();
  await page.getByRole('button', { name: /^결혼 비용/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  const g = db.goals.find((x) => x.name === '결혼 비용');
  expect(g).toMatchObject({ start_saved: 20_000_000, target_amount: 30_000_000 });
  await expect(page.getByText('20,000,000원', { exact: true }).first()).toBeVisible();
  // 2026-12-04: 상세에서 진행·모은 내역은 없앴고, 만들 때 넣은 금액은 접힌 줄 ‘이미 모은 금액’
  await expect(
    page.locator('.hg-form__fold', { hasText: '이미 모은 금액' }),
  ).toContainText('20,000,000원');
  // 체크하면 시작값에 더해짐(2026-12-04부터 확인은 W-02에서만)
  await page.goto('/salary');
  await page.getByRole('button', { name: /^결혼 비용/ }).click();
  await page.getByRole('button', { name: '계획대로 했어요' }).click();
  await page.goto('/salary/items/' + (g?.id ?? ''));
  await expect(
    page.locator('.hg-form__fold', { hasText: '이미 모은 금액' }),
  ).toContainText('20,000,000원');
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

test('W-10a 고치기: 이름 바로 저장, 목표 금액 지우기, 항목 지우기는 확인창 뒤 휴지통', async ({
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

  await page.goto('/salary/items/goal-h/edit/amount');
  await page.getByRole('button', { name: '목표 금액 지우기' }).click();
  await expect(page.getByText('목표 금액을 지웠어요')).toBeVisible();
  // 목표 금액을 지우면 기한도 같이 지움
  expect(home.target_amount).toBeNull();
  expect(home.deadline).toBeNull();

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

test('달성: 체크로 목표 금액에 닿으면 W-12 축하 → W-12a ‘계속 모을게요’ = 목표 금액만 지우고 줄은 그대로', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.goals.push({
    id: 'goal-tv',
    template: 'custom',
    name: '가전 바꾸기',
    kind: 'once',
    priority: 2,
    target_amount: 300_000,
    other_held: 0,
    deadline: null,
    status: 'active',
    achieved_seen: [],
    owner_user_id: null,
    created_by: chanwoo.id,
    visibility: 'all',
    details: {},
    closed_at: null,
    deleted_at: null,
    created_at: '2026-06-01T00:00:00Z',
  });
  const sp = db.splits[0];
  if (!sp) throw new Error('seed');
  sp.split_line.push({
    id: 'split-1-line-tv',
    split_id: 'split-1',
    kind: 'saving',
    goal_id: 'goal-tv',
    user_id: null,
    name: null,
    amount: 300_000,
    sort: 2,
  });
  (db.checklists[0]?.pay_check_line as Record<string, unknown>[]).push({
    id: 'split-1-line-tv-c',
    split_id: 'split-1',
    kind: 'saving',
    goal_id: 'goal-tv',
    user_id: null,
    name: null,
    amount: 300_000,
    planned: 300_000,
    actual: null,
    state: 'wait',
    sort: 2,
    checked_by: null,
    checked_at: null,
  });
  db.goalStory = { months: 4, together: 0 };
  await page.goto('/salary');
  await checkRow(page, '가전 바꾸기');
  await expect(page).toHaveURL(/\/salary\/items\/goal-tv\/achieved(\?from=checklist)?$/);
  await expect(page.getByText('4개월 만에 모았어요')).toBeVisible();
  // 축하 화면 위에 체크 ‘되돌리기’ 토스트가 남지 않음(2026-11-09)
  await expect(page.getByText('가전 바꾸기에 300,000원 더했어요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  expect(db.goals.find((g) => g.id === 'goal-tv')?.status).toBe('achieved');
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '가전 바꾸기를 어떻게 할까요?' })).toBeVisible();
  await page.getByRole('radio', { name: '계속 모을게요' }).click();
  await expect(page.getByText('목표 금액을 지우고 계속 모을게요')).toBeVisible();
  const tv = db.goals.find((g) => g.id === 'goal-tv');
  expect(tv?.target_amount).toBeNull();
  expect(tv?.closed_at ?? null).toBeNull();
  expect(sp.split_line.some((l) => l.goal_id === 'goal-tv')).toBe(true);
});

test('달성 되돌리기: 고르기 전에 체크를 풀어 목표 금액 아래로 내려가면 모으는 중, 다시 체크하면 다시 축하', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  // 목표 금액 95만: 이번 달 줄을 체크하면 달성
  Object.assign(home, { target_amount: 950_000, deadline: null });
  await page.goto('/salary');
  await checkRow(page, '내 집 마련');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/achieved(\?from=checklist)?$/);
  expect(home.status).toBe('achieved');
  await page.goto('/salary');
  await uncheckRow(page, '내 집 마련');
  await expect.poll(() => home.status).toBe('active');
  expect(db.notifications.some((n) => n.kind === 'goal_achieved')).toBe(false);
  await page.goto('/salary/items/goal-h');
  // 2026-12-04: 상세에 진행 머리가 없어 목표 금액은 접힌 줄로 본다
  await expect(page.locator('.hg-form__fold', { hasText: '목표 금액' })).toContainText('950,000원');
  // 다시 체크하면 다시 축하
  await page.goto('/salary');
  await checkRow(page, '내 집 마련');
  await expect(page).toHaveURL(/\/salary\/items\/goal-h\/achieved(\?from=checklist)?$/);
});

test('W-12a ‘그만할게요’: 월 수입 계획 줄이 빠지고 W-01 접힌 묶음', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const home = db.goals.find((g) => g.id === 'goal-h');
  if (!home) throw new Error('seed');
  Object.assign(home, { status: 'achieved', achieved_seen: [chanwoo.id] });
  await page.goto('/salary/items/goal-h/after');
  await expect(page.getByRole('heading', { name: '내 집 마련을 어떻게 할까요?' })).toBeVisible();
  await page.getByRole('radio', { name: '그만할게요' }).click();
  await expect(page.getByText('그만 모으기로 했어요')).toBeVisible();
  expect(home.closed_at).toBeTruthy();
  expect(db.splits[0]?.split_line.some((l) => l.goal_id === 'goal-h')).toBe(false);
  await page.goto('/salary/items/goal-h');
  await expect(page.getByText('그만 모으기로 했어요')).toBeVisible();
  await page.goto('/salary/plan/current');
  await expect(page.getByText('그만 모은 것 1개')).toBeVisible();
});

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
      target_amount: 2_000_000,
    },
    {
      ...base,
      id: 'goal-c',
      name: '찬우 자전거',
      priority: 3,
      owner_user_id: chanwoo.id,
      visibility: 'all',
      target_amount: 1_000_000,
    },
  );
  await page.goto('/salary/items/goal-y');
  // ADR 0015: 파트너 저금도 누구나 고친다 — ‘보기만’ 안내·자물쇠 없이 고치는 줄이 보인다
  // (이름 가리기 ‘개인 저축·투자’는 공개 범위 목(mock)이 그대로 둔 별개 표시).
  // W-10 ⋯ 메뉴는 2026-12-16 사용자 결정으로 없앴으므로 고칠 수 있는 줄로 본다
  await expect(page.getByText('예빈님 몫이에요. 보기만 할 수 있어요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '더보기' })).toHaveCount(0);
  await expect(page.locator('.hg-form__fold', { hasText: '목표 금액' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /항목 지우기$/ })).toBeVisible();

  // 저금마다 공개는 없앰(2026-11-13), S-13 ① 내 월급 계획 공개도 없앰(2026-11-30 ADR 0011)
  await page.goto('/settings/visibility');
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
  await page.goto('/salary/items/goal-h/edit/amount');
  await expect(page.getByRole('textbox').first()).toBeVisible();
  // 화면을 연 뒤 파트너가 30초 전에 1억 2,000만 원으로 바꿈
  Object.assign(home, {
    target_amount: 120_000_000,
    updated_by: 'yebin-id',
    updated_at: new Date(NOW.getTime() - 30_000).toISOString(),
  });
  await page.getByRole('textbox').first().fill('130000000');
  await page.getByRole('button', { name: '저장하기' }).click();
  const choice = page.getByRole('group', { name: '어느 쪽으로 할까요?' });
  await expect(choice).toContainText('예빈님이 방금 이 값을 바꿨어요');
  await expect(choice.getByRole('button', { name: /내 값/ })).toContainText('130,000,000원');
  await expect(choice.getByRole('button', { name: /예빈님 값/ })).toContainText('120,000,000원');
  expect(home.target_amount).toBe(120_000_000);
  await choice.getByRole('button', { name: /내 값/ }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
  expect(home.target_amount).toBe(130_000_000);
});
