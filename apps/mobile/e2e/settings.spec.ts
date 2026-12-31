import { goOffline, goOnline } from './offline';
import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, mockV22Settings } from './mocks';
import { pickDate, pickYear } from './wheel';
import { homeTaskTexts } from './home-tasks';
import { fillAmount } from './form';

// 설정(docs/spec/25-settings.md S-10, S-11, S-11a, S-14, S-14a). 찬우(시작, 25일)와 합류한 예빈(10일), 웹

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

function seed(db: MemDb) {
  Object.assign(db.me, {
    nickname: '찬우',
    side: 'groom',
    employment: 'regular',
    monthly_income: 3_500_000,
    payday: 25,
    payday_last: false,
    allowance: 500_000,
    onboarding_step: 'O-67',
    onboarding_done_at: '2026-09-20T01:00:00Z',
    space_id: 'space-1',
  });
  db.space = {
    id: 'space-1',
    created_by: db.me.id,
    couple_state: 'connected',
    joint_cycle_day: null,
    partner_nickname: '예빈',
    marriage_status: 'married',
    partner_income: 2_500_000,
    fixed_total: 1_000_000,
    living_budget: 550_000,
    loan_repayment: 300_000,
    split_mode: 'half',
    account_mode: 'roles',
    base_day: 25,
    base_day_last: false,
  };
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
  db.assets.push({
    id: 'a-sav',
    side: 'asset',
    grp: 'deposit',
    kind: 'saving',
    name: '청년 적금',
    amount: 3_000_000,
    principal: null,
    maturity_date: '2026-10-30',
    owner: 'joint',
    owner_user_id: null,
    visibility: 'all',
    status: 'held',
    created_by: db.me.id,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
  });
  db.incomeEvents.push({
    id: 'ev',
    owner_user_id: db.me.id,
    name: '상여금',
    amount: 2_000_000,
    month: 11,
    yearly: true,
    created_at: '2026-09-21T00:00:00Z',
    deleted_at: null,
  });
}

// 좁은 창은 홈 머리 ☰ 서랍 맨 아래 ‘설정’ 줄(2026-12-01 머리 톱니에서 옮김), 넓은 창은 사이드바 아바타 줄
const open = async (page: Page, narrow: boolean) => {
  if (narrow) {
    await page.goto('/');
    await expect(page.locator('.hg-hubtile, .hg-hub .hg-card--fill').first()).toBeVisible();
    await page.locator('.hg-frame__mhead').getByRole('button', { name: '메뉴' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '설정', exact: true }).click();
  } else {
    await page.goto('/calendar/list');
    await page
      .locator('.hg-appside')
      .getByRole('button', { name: '설정 열기', exact: true })
      .click();
  }
  await expect(page).toHaveURL(/\/settings$/);
};

test('설정 홈(S-10) → 내 정보(S-11): 이름, 알림 이메일, 결혼·출생연도, 월 수입 묶음, 앞당기기, 로그아웃', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { split_mode: 'income', holiday_shift: true });
  db.me.notify_email = 'chanwoo@example.com';
  await open(page, info.project.name === 'narrow');

  // 첫 줄은 ‘내 정보’ + 내 이름(2026-11-16, 두 사람 이름 카드가 아님)
  const me = page.getByRole('button', { name: /^내 정보/ });
  await expect(me).toContainText('찬우');
  await expect(page.locator('main').getByRole('button', { name: /^알림/ })).toContainText(
    '푸시 알림 켜짐',
  );
  // 우리 둘(S-12) 줄은 두 사람 카드 바로 아래, 보조 글 “연결됨”(2026-11-16 서랍에서 옮김)
  await expect(page.locator('main .hg-listrow').nth(1)).toContainText('우리 둘');
  await expect(page.getByRole('button', { name: /^우리 둘/ })).toContainText('연결됨');
  // 강약 기준 적용 1차 ‘공통’(2026-11-27): 상태 글자 값은 15/400 slate, 값 없이 ›만 있는 줄은 이름 15/400 ink-2
  const stateValue = page.getByRole('button', { name: /^우리 둘/ }).locator('.hg-listrow__value');
  await expect(stateValue).toHaveClass(/is-soft/);
  await expect(stateValue).toHaveCSS('font-size', '15px');
  await expect(stateValue).toHaveCSS('font-weight', '400');
  const helpRow = page.locator('main').getByRole('button', { name: '도움말', exact: true });
  await expect(helpRow).toHaveClass(/hg-listrow--nav/);
  await expect(helpRow.locator('.hg-listrow__label')).toHaveCSS('font-size', '15px');
  await expect(helpRow.locator('.hg-listrow__label')).toHaveCSS('font-weight', '400');
  await axe(page);
  await me.click();

  await expect(page).toHaveURL(/\/settings\/me$/);
  await expect(page.getByRole('button', { name: /이름/ })).toContainText('찬우');
  await expect(page.getByRole('button', { name: /두 사람 사이/ })).toContainText('했어요');
  // 내 월급이 먼저, 아래 예빈 월급 줄은 보기만(2026-11-15 3차 검토). 관리 방식 줄은 없음(2026-11-30), 연결되면 체크리스트 만드는 날
  const salary = page.getByRole('button', { name: /내 월 수입/ });
  // 2026-12-03 ‘설정 기준’: 값은 금액만, 월급날은 이름 아래 보조 줄
  await expect(salary).toContainText('3,500,000원');
  await expect(salary).toContainText('매달 25일');
  await expect(salary).not.toContainText('예빈');
  // 2026-12-31 사용자 승인 S-11 개선안: 보이는 이름은 “나” / “예빈님”, 화면 읽기 이름은 월 수입 뜻 그대로
  await expect(salary).toHaveAccessibleName(/^내 월 수입/);
  await expect(salary.locator('.hg-listrow__label [aria-hidden="true"]')).toHaveText('나');
  const partnerRow = page.locator('.hg-listrow', { hasText: '예빈님 월 수입' });
  await expect(partnerRow.locator('.hg-listrow__label [aria-hidden="true"]')).toHaveText('예빈님');
  await expect(partnerRow.locator('.hg-listrow__label .hg-sr')).toHaveText('예빈님 월 수입');
  await expect(partnerRow).toContainText('2,500,000원');
  await expect(partnerRow).toContainText('매달 10일');
  await expect(partnerRow.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /월 수입 관리 방식/ })).toHaveCount(0);
  const planDay = page.getByRole('button', { name: /월 수입날 확인 목록 만드는 날/ });
  await expect(planDay).toHaveCount(0); // 2026-12-28 사용자 결정으로 없앤 줄
  await expect(salary.locator('.hg-listrow__value')).toHaveCSS('font-size', '17px');
  await expect(salary.locator('.hg-listrow__value')).toHaveCSS('font-weight', '700');
  const salaryHead = page.getByRole('heading', { name: '월 수입', exact: true });
  await expect(salaryHead).toHaveCSS('font-size', '15px');
  await expect(salaryHead).toHaveCSS('font-weight', '700');
  // 알림 이메일(S-11b, 2026-11-04 줄 → 화면): 형식 오류면 저장 안 됨
  await page.getByRole('button', { name: /알림 이메일/ }).click();
  await expect(page).toHaveURL(/\/settings\/me\/email$/);
  // 2026-12-30 승인 시안: S-11c와 같은 한 화면 입력(머리 제목 + 보이는 이름표. 늘 보이던 도움말은 같은 날 없앰)
  await expect(page.getByRole('heading', { name: '알림 이메일' })).toBeVisible();
  const email = page.getByRole('textbox', { name: '알림 받을 이메일' });
  await expect(page.getByText('로그인 이메일은 바뀌지 않아요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await email.fill('chanwoo@');
  await expect(page.getByText('이메일 주소를 다시 확인해 주세요')).toBeVisible();
  await expect(email).toHaveAccessibleDescription('이메일 주소를 다시 확인해 주세요');
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await axe(page);
  // 입력하다 ‹로 나가면 확인(확인창 기준 ②), 이어서 쓰면 그대로
  await page.getByRole('button', { name: '뒤로' }).first().click();
  const leave = page.getByRole('alertdialog', { name: '그만둘까요?' });
  await expect(leave).toBeVisible();
  await leave.getByRole('button', { name: '이어서 쓸게요' }).click();
  await expect(leave).toHaveCount(0);
  await expect(email).toHaveValue('chanwoo@');
  await email.fill(' New@Example.com ');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect.poll(() => db.me.notify_email).toBe('new@example.com');
  await expect(page).toHaveURL(/\/settings\/me$/);
  await expect(page.getByRole('button', { name: /알림 이메일/ })).toContainText('new@example.com');
  // 2026-12-09 사용자 결정: ‘월급 계획 열기’ 줄은 없앰(설정은 값을 고치는 곳, 이동은 서랍·홈으로)
  await expect(page.getByRole('button', { name: '월 수입 계획 열기' })).toHaveCount(0);
  // 앞당기기 끄기(두 사람 공통)
  // 2026-12-08: 이름 자리는 짧은 이름, 문장은 보조 줄(설정 기준)
  // 2026-12-31 사용자 승인 S-11 개선안: 이름 ‘수입일 앞당기기’ + 도움말 새 문장
  const shift = page.getByRole('switch', { name: '수입일 앞당기기' });
  await expect(page.getByText('주말이나 공휴일이면 두 사람 모두 앞당겨 표시해요.')).toBeVisible();
  await expect(page.getByText('주말·공휴일 앞당기기')).toHaveCount(0);
  await expect(shift).toHaveAttribute('aria-checked', 'true');
  await shift.click();
  await expect.poll(() => db.space?.holiday_shift).toBe(false);
  await axe(page);

  // 이름(S-11a)
  await page.getByRole('button', { name: /이름/ }).click();
  await expect(page.getByRole('heading', { name: '이름' })).toBeVisible();
  await expect(page.getByText('이름 또는 애칭', { exact: true })).toBeVisible();
  const nickname = page.getByRole('textbox', { name: '이름 또는 애칭', exact: true });
  await expect(nickname).toHaveValue('찬우');
  await expect(nickname).not.toBeFocused();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await nickname.click();
  await expect(nickname).toBeFocused();
  // 파트너와 같은 이름은 막는다(2026-12-11)
  await nickname.fill('예빈');
  await expect(page.getByText('예빈님과 같은 이름이에요. 다른 이름으로 알려 주세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  // 지우기 버튼
  await page.getByRole('button', { name: '지우기' }).click();
  await expect(nickname).toHaveValue('');
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await axe(page);
  await nickname.fill('찬우씨');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.nickname).toBe('찬우씨');

  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('알림 설정(S-14, S-14a): 푸시 하나, 묶음 토글, 푸시 끄면 줄도 꺼짐, 방해 금지 시간', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await open(page, info.project.name === 'narrow');
  await page.locator('main').getByRole('button', { name: /^알림/ }).click();

  await expect(page).toHaveURL(/\/settings\/notifications$/);
  // 2026-11-04 이메일은 자동 예비로만: 이메일 설정 없음
  await expect(page.getByText('이메일은 한 달에 6번까지만 보내요')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: '이메일' })).toHaveCount(0);
  const card = page.getByRole('region', { name: '알림 종류' });
  // 2026-12-29 사용자 결정 ‘경조사 상세 화면과 미리 알림 없애기’: 미리 알림 시점 고르기와 경조사 종류 줄은 없다
  await expect(card.getByRole('group', { name: '경조사·기념일 미리 알림' })).toHaveCount(0);
  await expect(card.getByRole('switch', { name: '경조사가 다가올 때' })).toHaveCount(0);
  // P-11과 같은 종류 목록(push_kinds, 18 P-11 v3). 연결되면 ‘같이 쓰는 걸 바꿨을 때’, 손 줄이 없으면 월급날 줄 없음
  // 2026-12-31 승인 시안: ‘진행 소식’ → ‘저축·투자 소식’, ‘매달 우리 둘 소식’ → ‘월간 요약’(수입일 있는 사람 보조 문구)
  await expect(card.getByRole('switch', { name: '저축·투자 소식' })).toBeVisible();
  await expect(card.getByText('확인할 항목이 없는 달에는 수입일에 알려 드려요.')).toBeVisible();
  await expect(card.getByRole('switch', { name: /같이 쓰는 걸 바꿨을 때/ })).toBeVisible();
  await expect(card.getByRole('switch', { name: '내 용돈이 바뀌었을 때' })).toHaveCount(0);
  await expect(card.getByRole('switch', { name: '월 수입날 확인할 게 있을 때' })).toHaveCount(0);
  // 월간 요약(예전 이번 달 우리 둘, 3차 검토 D3): 연결되면 보임
  await expect(card.getByRole('switch', { name: '월간 요약' })).toBeVisible();
  await expect(
    card.getByText('수입일 다음 날, 수입 체크와 다가올 일정을 알려 드려요.'),
  ).toBeVisible();
  await expect(card.getByText(/진행 소식|매달 우리 둘 소식/)).toHaveCount(0);
  // 2026-12-30 승인 시안: 한 묶음(‘그 밖의 알림’ 소제목 없음), 금융 일정은 같은 카드 맨 아래, 연결됐으면 ‘파트너 초대’ 줄 없음, 보조 문구 없음
  await expect(card.getByRole('switch', { name: '금융 일정' })).toBeVisible();
  await expect(card.getByRole('switch', { name: '파트너 초대' })).toHaveCount(0);
  await expect(page.getByText('그 밖의 알림')).toHaveCount(0);
  await expect(page.getByText('잠금 화면에서는 금액을 늘 가려요')).toHaveCount(0);
  await expect(page.getByText('계정 보안처럼 꼭 알아야 할 안내는 이메일로도 보내요')).toHaveCount(
    0,
  );
  await card.getByRole('switch', { name: '저축·투자 소식' }).click();
  await expect
    .poll(() => (db.me.push_kinds as Record<string, boolean> | undefined)?.progress_news)
    .toBe(false);
  await expect(page.getByText('제안')).toHaveCount(0);
  await axe(page);

  // 푸시를 끄면 확인 없이 끄고, 아래 줄도 꺼짐
  await page
    .getByRole('region', { name: '푸시 알림' })
    .getByRole('switch', { name: /푸시 알림/ })
    .click();
  await expect.poll(() => (db.me.noti_prefs as { push?: boolean })?.push).toBe(false);
  await expect(page.getByText('알림 센터에서만 볼 수 있어요')).toBeVisible();
  // 푸시를 끄면 종류 줄도 꺼진다(2026-12-29: 경조사 체크 목록 대신 종류 스위치로 확인)
  await expect(card.getByRole('switch', { name: '저축·투자 소식' })).toBeDisabled();

  // 방해 금지 시간
  await expect(page.getByRole('button', { name: /방해 금지 시간/ })).toContainText(
    '밤 10시 ~ 아침 8시',
  );
  await page.getByRole('button', { name: /방해 금지 시간/ }).click();
  // 2026-12-30 승인 시안: 한 화면 입력(머리 제목 + 묶음 제목), 바꾸기 전엔 저장 꺼짐
  await expect(page.getByRole('heading', { name: '방해 금지 시간' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '알림을 받지 않을 시간' })).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  // 시작·끝 한 줄 + 시(0~23) 칸 시트(2026-11-26 휠에서 바꿈)
  await expect(page.getByRole('button', { name: '시작, 밤 10시' })).toBeVisible();
  await page.getByRole('button', { name: '시작, 밤 10시' }).click();
  const hours = page.getByRole('dialog', { name: '시작' });
  await expect(hours.getByRole('radio', { name: '밤 10시' })).toBeChecked();
  await hours.getByRole('radio', { name: '밤 10시' }).press('ArrowRight');
  await expect(hours.getByRole('radio', { name: '밤 11시' })).toBeChecked();
  await axe(page);
  await hours.getByRole('button', { name: '밤 11시 선택' }).click();
  await expect(page.getByRole('button', { name: '시작, 밤 11시' })).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeEnabled();
  await axe(page);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  // 마케팅 정보 받기(기본 꺼짐) → 켜면 동의 기록 + “{날짜} 동의”
  const mk = page.getByRole('switch', { name: '마케팅 정보 받기' });
  await expect(mk).toHaveAttribute('aria-checked', 'false');
  await mk.click();
  await expect(mk).toHaveAttribute('aria-checked', 'true');
  expect(db.consents.at(-1)).toMatchObject({ kind: 'marketing', agreed: true, source: 'settings' });
  await expect(page.getByText(/동의$/)).toBeVisible();
  expect(db.me).toMatchObject({ quiet_start: 23 });
});

test('월 수입(S-11c 언제부터), 옛 관리 형태 주소는 S-11로, 결혼 상태·날짜(S-11g·h), 출생연도(S-11i)', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const v = await mockV22Settings(page, db, NOW);
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /^내 정보/ }).click();

  // 내 월급
  await page.getByRole('button', { name: /내 월 수입/ }).click();
  await expect(page.getByRole('heading', { name: '월 실수령액' })).toBeVisible();
  await fillAmount(page, '한 달 실수령액은 얼마예요?', 3_800_000);
  await axe(page);
  // 금액이 바뀌면 “이 금액을 언제부터 적용할까요?”(2026-12-30 S-11c 개선안). 이번 달(10월)부터면 월급날(25일) 전이어도 바로 적용
  // (2026-11-13 P2 = A, 07 5장)
  // 한 화면(2026-11-24): 금액을 바꾸면 같은 화면에 “언제부터” 섹션이 붙음
  await expect(page.getByRole('heading', { name: '이 금액을 언제부터 적용할까요?' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('월 수입을 바꿨어요')).toBeVisible();
  expect(db.me.monthly_income).toBe(3_800_000);
  expect(v.calls.find((c) => c.fn === 'schedule_salary_change')?.body).toMatchObject({
    p_amount: 3_800_000,
    p_from: '2026-10-01',
  });
  await expect(page.getByText(/2026년 10월부터 3,800,000원/)).toHaveCount(0);

  // 관리 형태(S-11f)·요청 확인(S-11j)은 없앰(2026-11-30 ADR 0011): 줄이 없고 옛 주소는 S-11, 요청 확인은 홈
  await expect(page.getByRole('button', { name: /월 수입 관리 방식/ })).toHaveCount(0);
  await page.goto('/settings/couple/style');
  await expect(page).toHaveURL(/\/settings\/me$/);
  await page.goto('/settings/me/salary-mode');
  await expect(page).toHaveURL(/\/settings\/me$/);
  await page.goto('/settings/couple/style/request/mr-1');
  await expect(page).toHaveURL(/\/$/);

  // 2026-12-28 사용자 결정 ‘이 기능 이제 필요 없잖아’: ‘월 수입날 확인 목록 만드는 날’ 줄은 없앴다
  await page.goto('/settings/me');
  await expect(page.getByRole('button', { name: /월 수입날 확인 목록 만드는 날/ })).toHaveCount(0);

  // 결혼 상태 준비 중 → 결혼식(2026-11-30 ‘결혼 예정일’에서)
  await page.getByRole('button', { name: /두 사람 사이/ }).click();
  await page.getByRole('radio', { name: '결혼 준비 중이에요' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByRole('heading', { name: '결혼식 날짜' })).toBeVisible();
  await pickDate(page, '결혼식은 언제예요?', '2027-05-15');
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.space).toMatchObject({ marriage_status: 'engaged', wedding_date: '2027-05-15' });
  // 2026-12-30: 보이는 날짜는 앱 공통 꼴, 화면 읽기 이름은 긴 꼴 그대로
  const weddingRow = page.getByRole('button', { name: /^결혼식/ });
  await expect(weddingRow).toContainText('2027. 5/15(토)');
  await expect(weddingRow).toHaveAccessibleName(/2027년 5월 15일/);

  // 출생연도
  await page.getByRole('button', { name: /출생연도/ }).click();
  await pickYear(page, '출생연도', 1993);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.birth_year).toBe(1993);
});

// 2026-12-30 승인 시안: S-11i도 한 화면 입력(FormScreen). 처음 입력은 한 줄·시트 모두 고른 해 없이 시작하고
// (시트는 올해 − 30 근처로 스크롤만) 직접 골라야 확정·저장, 기존 값은 보이고 바꿀 때만 저장
test('출생연도(S-11i): 처음 입력은 고른 해 없이, 기존 값은 바꿀 때만 저장', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.me.birth_year = null;
  // 2026-12-31 사용자 승인 S-11 개선안: S-11 줄은 비어 있으면 오른쪽 soft “연도 선택”(저장값은 그대로 비어 있음)
  await page.goto('/settings/me');
  const yearRow = page.getByRole('button', { name: /^출생연도/ });
  await expect(yearRow.locator('.hg-listrow__value')).toHaveText('연도 선택');
  await expect(yearRow.locator('.hg-listrow__value')).toHaveClass(/is-soft/);
  expect(db.me.birth_year).toBeNull();
  await page.goto('/settings/me/birth-year');
  await expect(page.getByRole('heading', { name: '출생연도 입력' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '출생연도', exact: true })).toBeVisible();
  const line = page.getByRole('button', { name: '출생연도, 연도 선택' });
  await expect(line).toBeVisible();
  const saveBtn = page.getByRole('button', { name: '저장하기' });
  await expect(saveBtn).toBeDisabled();
  await axe(page);

  // 시트: 고른 칸 없음, 주 버튼 “연도 선택” 꺼짐, 올해 − 30(1996) 근처가 보임
  await line.click();
  const dlg = page.getByRole('dialog', { name: '출생연도' });
  await expect(dlg.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(dlg.getByRole('button', { name: '연도 선택' })).toBeDisabled();
  await expect(dlg.getByRole('radio', { name: '1996년', exact: true })).toBeInViewport();
  // 고르지 않고 닫으면 그대로 비어 있음, 나가도 묻지 않음
  await page.keyboard.press('Escape'); // 시트만 닫힘(화면은 그대로)
  await expect(dlg).toBeHidden();
  await expect(line).toBeVisible();
  await expect(saveBtn).toBeDisabled();

  // 고르면 저장 켜짐, 저장 → S-11
  await pickYear(page, '출생연도', 1994);
  await expect(page.getByRole('button', { name: '출생연도, 1994년' })).toBeVisible();
  await expect(saveBtn).toBeEnabled();
  if (info.project.name.includes('dark') || info.project.name.includes('narrow')) await axe(page);
  await saveBtn.click();
  await expect(page).toHaveURL(/\/settings\/me$/);
  expect(db.me.birth_year).toBe(1994);

  // 기존 값: 제목 “출생연도 수정”, 값이 보이고 시트도 그 해가 골라진 채, 같은 해면 저장 꺼짐
  await page.goto('/settings/me/birth-year');
  await expect(page.getByRole('heading', { level: 1, name: '출생연도' })).toBeVisible();
  await expect(page.getByRole('button', { name: '출생연도, 1994년' })).toBeVisible();
  await expect(saveBtn).toBeDisabled();
  await page.getByRole('button', { name: '출생연도, 1994년' }).click();
  await expect(dlg.getByRole('radio', { name: '1994년', exact: true })).toBeChecked();
  await expect(dlg.getByRole('button', { name: '1994년 선택' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();

  // 바꾸고 ‹로 나가면 확인창(입력하다 떠나기)
  await pickYear(page, '출생연도', 1990);
  await expect(saveBtn).toBeEnabled();
  await page.getByRole('button', { name: '뒤로' }).first().click();
  await expect(page.getByText('그만둘까요?')).toBeVisible();
  await page.getByRole('button', { name: '그만둘게요' }).click();
  await expect(page).not.toHaveURL(/birth-year/);
  expect(db.me.birth_year).toBe(1994);
});

test('우리 둘(S-12): 연결됨 예비부부 결혼 예정일 D-day', async ({ page }, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { marriage_status: 'engaged', wedding_date: '2027-01-09' });
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /^우리 둘/ }).click();
  await expect(page).toHaveURL(/\/settings\/couple$/);
  // 2026-12-31 사용자 승인 S-12 개선안: 머리 제목 ‘우리 둘’(예전 ‘우리 둘 정보’), 두 이름 사이 “ · ”
  await expect(page.getByRole('heading', { level: 1, name: '우리 둘', exact: true })).toBeVisible();
  await expect(page.getByText('우리 둘 정보')).toHaveCount(0);
  await expect(page.getByText('찬우 · 예빈', { exact: true })).toBeVisible();
  await expect(page.getByText('연결됨', { exact: true })).toBeVisible();
  await expect(page.getByText('결혼 예정일')).toBeVisible();
  // 2026-12-30 앱 공통 날짜 꼴(core formatSlashDowYear)
  await expect(page.getByText('2027. 1/9(토)')).toBeVisible();
  await expect(page.getByText('D-94')).toBeVisible();
  await expect(page.getByText('초대 코드')).toHaveCount(0);
  await axe(page);
  // 뒤로 = ‹ 설정(S-10)
  await page.getByRole('button', { name: /뒤로/ }).first().click();
  await expect(page).toHaveURL(/\/settings$/);
});

test('우리 둘(S-12): 합류 전 초대하기(코드 상자, 링크 복사, 카톡), 새 코드 받기, 만료', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 합류 전에는 홈에 못 들어가고 합류 대기(O-70)에 머문다.
  // 설정·내 정보는 대기 중에도 열리므로(게이트가 /settings는 통과) S-12로 바로 간다
  Object.assign(db.space ?? {}, { couple_state: 'not_joined', partner_nickname: null });
  db.partner = null;
  await page.goto('/settings');
  // 미합류 상태 나눔(S3-18): 코드가 없으면 ‘초대 전’
  await expect(page.getByRole('button', { name: /^우리 둘/ })).toContainText('초대 전');
  await page.getByRole('button', { name: /^우리 둘/ }).click();

  // 합류 전에 열면 코드를 바로 만들어 코드 상자가 처음부터 보임(2026-11-15 3차 검토 U10)
  await expect(page.getByRole('button', { name: '받은 초대 코드가 있어요' })).toBeVisible();
  const box = page.getByRole('button', { name: /초대 코드 K 7 M 2 Q X/ });
  await expect(box).toContainText('K7M2QX');
  await expect(page.getByText('10월 22일까지')).toBeVisible();
  await expect(page.getByRole('button', { name: '링크 복사' })).toBeVisible();
  await expect(page.getByRole('button', { name: '카톡으로 보내기' })).toBeVisible();
  await axe(page);

  // 새 코드 받기: 이전 코드는 바로 만료
  await page.getByRole('button', { name: '새 코드 받기' }).click();
  await expect(page.getByText('새 코드를 받았어요. 이전 코드는 이제 못 써요')).toBeVisible();
  await expect(page.getByRole('button', { name: /초대 코드 K 7 M/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /초대 코드 R 1 N E W X/ })).toBeVisible();
  expect(db.invites.map((i) => i.code)).toEqual(['R1NEWX', 'K7M2QX']);
  expect(db.invites[1]?.expires_at).toBe('2026-10-01T00:00:00Z');

  // 만료
  const last = db.invites[0];
  if (last) last.expires_at = '2026-10-05T00:00:00Z';
  await page.reload();
  await expect(page.getByText('초대가 만료됐어요')).toBeVisible();
  await page.getByRole('button', { name: '새 코드 받기' }).click();
  await expect(page.getByText('초대가 만료됐어요')).toHaveCount(0);
  await expect(page.getByText('10월 22일까지')).toBeVisible();
  await axe(page);
});

test('우리 둘(S-12): 합류하는 중 → 초대 취소(확인 Modal), 받은 코드 입구(D1, D4)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 2026-12-07 ADR 0013: 합류 전에는 홈 대신 합류 대기(O-70)이고 설정만 열린다
  Object.assign(db.space ?? {}, { couple_state: 'not_joined', partner_nickname: null });
  db.partner = null;
  db.invites.push({
    code: 'K7M2QX',
    expires_at: '2026-10-22T00:00:00Z',
    used_at: null,
    reserved_by: 'yebin',
    reserved_until: '2026-10-09T00:00:00Z',
  });
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: /^우리 둘/ })).toContainText('합류하는 중');
  await page.goto('/settings/couple');
  await expect(page.getByText('파트너가 합류하는 중이에요')).toBeVisible();
  // 합류하는 중에는 코드 상자도, 받은 코드 입구도 없음
  await expect(page.getByRole('button', { name: /초대 코드 K/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '받은 초대 코드가 있어요' })).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '초대 취소' }).click();
  const dialog = page.getByRole('alertdialog', { name: '초대를 취소할까요?' });
  await expect(dialog).toContainText('지금 코드는 더 쓸 수 없어요');
  await axe(page);
  await dialog.getByRole('button', { name: '취소할게요' }).click();
  await expect(page.getByText('초대를 취소했어요')).toBeVisible();
  await expect(page.getByText('초대가 만료됐어요')).toBeVisible();
  expect(db.invites[0]?.reserved_by).toBeNull();

  // 받은 코드가 있어요 → P-01 코드 입력, 뒤로 = S-12
  await page.getByRole('button', { name: '받은 초대 코드가 있어요' }).click();
  await expect(page).toHaveURL(/\/i$/);
  await expect(page.getByRole('heading', { name: '초대 코드를 입력해 주세요' })).toBeVisible();
  await page
    .getByRole('button', { name: /^(뒤로|이전)$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/couple$/);
});

test('연결 해제 요청(S-12a·c): 지워지는 것, “연결 해제” 입력, 대기(월 수입 계획 멈춤), 요청 취소', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /^우리 둘/ }).click();
  // 2026-11-15 3차 검토 U10: 연결 상태 S-12에 알림 화면 줄(2026-12-30 UX 검수로 ‘활동 기록’ → ‘알림 보기’)
  await expect(page.getByRole('button', { name: '활동 기록' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '알림 보기' })).toBeVisible();
  await page.getByRole('button', { name: '연결 해제' }).click();

  // S-12a 안내(v2.2): 남는 것 / 지워지는 것, 30일 복구 안내 없음
  await expect(page.getByRole('heading', { name: '연결을 해제할까요?' })).toBeVisible();
  await expect(
    page.getByText('내 명의 자산과 대출, 내 몫 월 수입 계획과 저축·투자, 모은 내역'),
  ).toBeVisible();
  await expect(
    page.getByText('같이 쓰던 월 수입 계획과 저축·투자, 공동 명의, 경조사'),
  ).toBeVisible();
  await expect(page.getByText('예빈님이 확인하거나 14일이 지나면 해제돼요')).toBeVisible();
  await expect(page.getByText(/30일 안에는 다시 연결/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '데이터 내보내기' })).toBeVisible();
  // 데이터 내보내기 → S-18a(2026-12-30 S-18에서 떼어 냄), 뒤로 = 이 화면(S3-07)
  await page.getByRole('button', { name: '데이터 내보내기' }).click();
  await expect(page).toHaveURL(/\/settings\/data\/export$/);
  await page
    .getByRole('button', { name: /연결 해제|뒤로/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/couple\/unlink$/);
  await axe(page);
  await page.getByRole('button', { name: '다음' }).click();

  // S-12c 입력 후 요청
  const send = page.getByRole('button', { name: '연결 해제 요청하기' });
  await expect(
    page.getByRole('heading', { name: '확인을 위해 ‘연결 해제’라고 입력해 주세요' }),
  ).toBeVisible();
  await expect(send).toBeDisabled();
  await page.getByLabel('연결 해제').fill('연결해제');
  await expect(send).toBeDisabled();
  await page.getByLabel('연결 해제').fill('연결 해제');
  await axe(page);
  await send.click();
  await expect(page.getByText('예빈님에게 연결 해제를 요청했어요')).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/couple$/);
  // 2026-11-24 구역 5: “연결 해제 대기 중”은 위 상태 값에 한 번만, 카드 제목은 “{이름}님 답을 기다리고 있어요”
  await expect(page.getByText('연결 해제 대기 중', { exact: true })).toHaveCount(1);
  await expect(page.getByText('예빈님 답을 기다리고 있어요')).toBeVisible();
  await expect(page.getByText('예빈님이 확인하거나 10월 21일이 되면 해제돼요')).toBeVisible();
  await expect(page.getByText('해제 전까지 월 수입 계획을 고칠 수 없어요')).toBeVisible();
  await axe(page);

  // 요청 취소 → 연결
  await page.getByRole('button', { name: '요청 취소' }).click();
  await expect(page.getByText('연결 해제 요청을 취소했어요')).toBeVisible();
  await expect(page.getByText('연결됨', { exact: true })).toBeVisible();
  expect(db.unlinks[0]?.status).toBe('cancelled');
});

test('연결 해제 요청 받음(S-12, S-12d) → 해제할게요 → 해제 안내(S-12h) → 시작하기(홈)', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  // 해제하면 같이 쓰던 것만 지우고 서버가 혼자 월급 계획을 만듦(2026-11-30 ADR 0011): S-12h ‘시작하기’ = 홈
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending' });
  db.unlinks.push({
    id: 'u1',
    space_id: 'space-1',
    requested_by: 'yebin',
    requested_at: '2026-10-05T01:00:00Z',
    deadline: '2026-10-19',
    ratio: 50,
    plan: [],
    status: 'pending',
    cancelled_at: null,
    confirmed_at: null,
  });
  await open(page, info.project.name === 'narrow');
  await expect(page.getByRole('button', { name: /^우리 둘/ })).toContainText('연결 해제 대기 중');
  await page.getByRole('button', { name: /^우리 둘/ }).click();
  await expect(page.getByText('예빈님이 연결 해제를 요청했어요')).toBeVisible();
  // 받은 사람에게는 날짜만(S3-03: “예빈님이 확인하거나 …”이던 것)
  await expect(page.getByText('10월 19일에 해제돼요')).toBeVisible();
  await expect(page.getByText(/확인하거나/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '요청 취소' })).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '확인하기' }).click();
  await expect(
    page.getByRole('heading', { name: '연결을 끊을까요?' }), // 2026-12-10 제목 줄임
  ).toBeVisible();
  await expect(page.getByText('10월 19일에 해제돼요')).toBeVisible();
  await expect(
    page.getByText('내 명의 자산과 대출, 내 몫 월 수입 계획과 저축·투자, 모은 내역'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '다르게 정리하기' })).toHaveCount(0);
  // v2.2(R-09): 주 버튼 ‘데이터 내보내기’, 보조 ‘해제할게요’
  await expect(page.getByRole('button', { name: '데이터 내보내기' })).toBeVisible();
  await axe(page);

  await page.getByRole('button', { name: '해제할게요' }).click();
  const dialog = page.getByRole('alertdialog', { name: '지금 연결을 해제할까요?' });
  await expect(dialog).toContainText('10월 19일을 기다리지 않고 바로 해제돼요');
  await axe(page);
  await dialog.getByRole('button', { name: '다시 생각할게요' }).click();
  expect(db.unlinks[0]?.status).toBe('pending');
  await page.getByRole('button', { name: '해제할게요' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: '해제할게요' }).click();
  await expect(page).toHaveURL(/\/settings\/couple\/unlinked$/);
  await expect(page.getByRole('heading', { name: '연결이 해제됐어요' })).toBeVisible();
  await expect(page.getByText('내 월 수입 계획과 저축·투자, 자산은 그대로예요')).toBeVisible();
  await expect(page.getByText(/30일 안에/)).toHaveCount(0);
  // 2026-12-14 사용자 결정: ‘같이 쓰던 것만 지웠어요’ 문장과 다시 연결 위치 안내 줄은 없앰
  await expect(page.getByText(/같이 쓰던 것만 지웠어요/)).toHaveCount(0);
  await expect(page.getByText(/다시 연결할 수 있어요/)).toHaveCount(0);
  expect(db.unlinks[0]?.status).toBe('confirmed');
  expect(db.goals).toHaveLength(0);
  await axe(page);
  // 서버가 만든 혼자 월급 계획을 이어 씀(예전 ‘O-30부터’ 없음)
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(db.rpc).not.toContain('start_after_unlink');
});

const soloAfterUnlink = (db: MemDb) => {
  Object.assign(db.space ?? {}, { couple_state: 'solo', partner_nickname: null });
  db.partner = null;
  db.unlinks.push({
    id: 'u1',
    space_id: 'space-old',
    requested_by: db.me.id,
    partner_id: 'yebin',
    requested_at: '2026-09-20T01:00:00Z',
    deadline: '2026-10-04',
    ratio: 50,
    plan: [],
    status: 'confirmed',
    how: 'agreed',
    confirmed_at: '2026-10-01T01:00:00Z',
  });
};

test('혼자 쓰기(S-12): 다시 연결하기(복구 없는 새 요청, 7일 1번), 새로 초대하기', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  soloAfterUnlink(db);
  const v = await mockV22Settings(page, db, NOW);
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /^우리 둘/ }).click();
  await expect(page.getByText('혼자 쓰는 중')).toBeVisible();
  await expect(page.getByText(/까지 다시 연결할 수 있어요/)).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '다시 연결하기' }).click();
  await expect(page.getByText('예빈님에게 다시 연결하자고 했어요')).toBeVisible();
  await expect(page.getByText('예빈님 답을 기다리고 있어요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 연결하기' })).toHaveCount(0);
  expect(v.reconnects[0]).toMatchObject({ from_user: db.me.id, status: 'open' });
  // 예빈이 ‘괜찮아요’ 한 뒤 7일 안에 다시 보내면 막힘
  Object.assign(v.reconnects[0] ?? {}, { status: 'declined' });
  await page.reload();
  await page.getByRole('button', { name: '다시 연결하기' }).click();
  await expect(page.getByText('다시 연결 요청은 7일에 한 번 보낼 수 있어요')).toBeVisible();

  await page.getByRole('button', { name: '새로 초대하기' }).click();
  await expect(page.getByRole('button', { name: /초대 코드 K 7 M 2 Q X/ })).toBeVisible();
  expect(db.space?.couple_state).toBe('not_joined');
  await axe(page);
});

test('다시 연결 요청 받음(S-12 → S-12g): 연결할게요 → 합류 흐름, 다시 받지 않을게요', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  soloAfterUnlink(db);
  const v = await mockV22Settings(page, db, NOW);
  const ask = () =>
    v.reconnects.push({
      id: `rc-${v.reconnects.length + 1}`,
      from_user: 'yebin',
      to_user: db.me.id,
      created_at: '2026-10-06T01:00:00Z',
      status: 'open',
      blocked: false,
      answered_at: null,
      invite_code: null,
    });
  ask();
  // 홈 띠 2번(19): 받은 열린 요청(reconnect_request)을 봄
  await page.goto('/');
  // 띠가 하나면 그 띠, 둘이면 “할 일 2개” 시트(19 ‘띠 하나로 묶기’, 2026-11-16)
  expect(
    (await homeTaskTexts(page)).some((t) => t.includes('예빈님이 다시 연결하자고 했어요')),
  ).toBe(true);
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /^우리 둘/ }).click();
  await expect(page.getByText('예빈님이 다시 연결하자고 해요')).toBeVisible();
  await page.getByRole('button', { name: '확인하기' }).click();
  await expect(page).toHaveURL(/\/settings\/couple\/reconnect$/);
  await expect(page.getByRole('heading', { name: '예빈님이 다시 연결하자고 해요' })).toBeVisible();
  await expect(page.getByText('연결하면 새로 같이 시작해요')).toBeVisible();
  // 복구 안내 없음(D10)
  await expect(page.getByText(/돌아와요|되살/)).toHaveCount(0);
  await axe(page);
  // 다시 받지 않을게요 → 그 뒤 요청은 조용히 거절
  await page.getByRole('button', { name: '다시 받지 않을게요' }).click();
  await expect(page).toHaveURL(/\/settings\/couple$/);
  expect(v.reconnects[0]).toMatchObject({ status: 'declined', blocked: true });
  // 다시 요청이 오면 ‘연결할게요’ → 받은 초대 코드로 합류 흐름
  ask();
  await page.goto('/settings/couple/reconnect');
  await expect(page.getByRole('heading', { name: '예빈님이 다시 연결하자고 해요' })).toBeVisible();
  await page.getByRole('button', { name: '연결할게요' }).click();
  await expect(page).toHaveURL(/\/(i\/K7M2QX|join\/)/);
  expect(v.reconnects[1]).toMatchObject({ status: 'accepted' });
});

const myStock = (db: MemDb, extra: Record<string, unknown> = {}) =>
  db.assets.push({
    id: 'a-stock',
    side: 'asset',
    grp: 'invest',
    kind: 'stock',
    name: '찬우 주식',
    amount: 2_000_000,
    principal: null,
    maturity_date: null,
    owner: 'person',
    owner_user_id: db.me.id,
    visibility: 'sum',
    status: 'held',
    created_by: db.me.id,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    deleted_at: null,
    ...extra,
  });

test('S-13 없음(2026-12-30 ‘순위 개인 동의’): 설정 홈에 순위 줄 없음, 옛 주소는 설정 홈으로', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  myStock(db);
  (db.me as Record<string, unknown>).rank_consent = true;
  const v = await mockV22Settings(page, db, NOW);
  await open(page, info.project.name === 'narrow');
  // 순위 동의는 첫 비교 확인창(H-17·F-08)에서 각자 받는다. 설정에는 줄도 스위치도 없다
  await expect(page.getByRole('button', { name: /자산 순위 같이 보기/ })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: '같이 보기' })).toHaveCount(0);
  await axe(page);
  for (const old of ['/settings/visibility', '/settings/visibility/preview']) {
    await page.goto(old);
    await expect(page).toHaveURL(/\/settings$/);
  }
  expect(v.calls.some((c) => c.fn === 'set_rank_consent')).toBe(false);
});

test('휴지통(S-21): 되살리기(연결된 두 사람 저금 항목도 바로), 영구 삭제', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  myStock(db, { deleted_at: '2026-10-03T01:00:00Z' });
  db.assets.push({
    id: 'a-old',
    side: 'debt',
    grp: 'loan',
    kind: 'credit',
    name: '옛 대출',
    amount: 1_000_000,
    owner: 'joint',
    owner_user_id: null,
    visibility: 'all',
    status: 'held',
    created_by: db.me.id,
    created_at: '2026-08-01T00:00:00Z',
    deleted_at: '2026-10-01T01:00:00Z',
  });
  db.goals.push({
    id: 'g-trip',
    space_id: 'space-1',
    template: 'travel',
    name: '여행',
    kind: 'once',
    priority: 2,
    status: 'active',
    target_amount: 3_000_000,
    deleted_at: '2026-10-05T01:00:00Z',
    unlinked: true,
  });
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /데이터/ }).click();
  await expect(page).toHaveURL(/\/settings\/data$/);
  await page.getByRole('button', { name: /휴지통/ }).click();
  await expect(page).toHaveURL(/\/settings\/trash$/);
  await expect(page.getByText('지운 항목은 30일 뒤 완전히 지워져요')).toBeVisible();
  await expect(page.getByText('10월 3일에 지웠어요')).toBeVisible();
  await expect(page.getByText('26일 남음')).toBeVisible();
  await axe(page);

  const rowOf = (name: string) => page.locator('.hg-listrow').filter({ hasText: name });
  await rowOf('찬우 주식').getByRole('button', { name: '되살리기' }).click();
  await expect(page.getByText('되살렸어요')).toBeVisible();
  await expect.poll(() => db.assets.find((a) => a.id === 'a-stock')?.deleted_at).toBeNull();

  await rowOf('여행').getByRole('button', { name: '되살리기' }).click();
  await expect.poll(() => db.goals.find((g) => g.id === 'g-trip')?.deleted_at).toBeNull();
  // 넣을 월급 계획이 없으면 연결 없이 되살리고 안내(25 S-21 3번, S11-10)
  await expect(page.getByText('원래 함께 있던 항목이 없어 이것만 되살렸어요')).toBeVisible();

  // 오프라인: 영구 삭제·비우기 비활성(S11-10)
  await goOffline(page);
  await expect(page.getByRole('button', { name: '휴지통 비우기' })).toBeDisabled();
  await expect(rowOf('옛 대출').getByRole('button', { name: '옛 대출 더보기' })).toBeDisabled();
  await expect(page.getByText('인터넷에 연결되면 할 수 있어요')).toBeVisible();
  await goOnline(page);

  await rowOf('옛 대출').getByRole('button', { name: '옛 대출 더보기' }).click();
  await page.getByRole('menuitem', { name: '영구 삭제' }).click();
  await expect(page.getByRole('alertdialog', { name: '완전히 지울까요?' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '지울게요' }).click();
  await expect(page.getByText('완전히 지웠어요')).toBeVisible();
  expect(db.assets.some((a) => a.id === 'a-old')).toBe(false);
});

test('데이터(S-18): 내보내기 zip, 사용 기록 보내기, 휴지통 개수', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  myStock(db, { visibility: 'all' });
  await page.goto('/settings/data');
  await expect(page.getByRole('button', { name: /휴지통/ })).toContainText('0개');
  // 2026-12-30 승인 시안: S-18은 목록(내보내기 › / 휴지통 / 사용 기록 / 계정 삭제), 보조 문구 없음
  await expect(page.getByRole('button', { name: '데이터 내보내기' })).toBeVisible();
  await expect(page.getByText('사진은 내보내기에 들어가지 않아요')).toHaveCount(0);
  await expect(page.getByText('앱을 고치는 데만 써요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '내보내기', exact: true })).toHaveCount(0);
  await axe(page);
  const toggle = page.getByRole('switch', { name: '사용 기록 보내기' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect.poll(() => db.me.analytics_off).toBe(true);

  // 웹 본인 확인(다시 로그인) 뒤 돌아온 것처럼 ?export=mine
  const dl = page.waitForEvent('download');
  await page.goto('/settings/data?export=mine');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('sweetwo-mine-20261007.zip');
  const path = await file.path();
  const bytes = (await import('node:fs')).readFileSync(path);
  const text = bytes.toString('utf8');
  expect(text).toContain('자산.csv');
  expect(text).toContain('찬우 주식');
  expect(text).not.toContain('청년 적금'); // 공동 항목은 ‘공동 데이터’에
});

test('데이터(S-18): PDF 요약(자산 요약 + 연간 요약)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  myStock(db, { visibility: 'all' });
  await page.goto('/settings/data/export');
  await expect(page.getByRole('heading', { name: '데이터 내보내기' })).toBeVisible();
  await page.getByRole('radio', { name: 'PDF 요약' }).click();
  await expect(page.getByRole('radio', { name: 'PDF 요약' })).toBeChecked();
  await axe(page);
  // 웹 본인 확인(다시 로그인) 뒤 돌아온 것처럼
  const dl = page.waitForEvent('download');
  await page.goto('/settings/data?export=joint&format=pdf');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('sweetwo-joint-20261007.pdf');
  const bytes = (await import('node:fs')).readFileSync(await file.path());
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect(bytes.length).toBeGreaterThan(100_000); // 글꼴 포함
  if (process.env.E2E_PDF_OUT)
    (await import('node:fs')).writeFileSync(process.env.E2E_PDF_OUT, bytes);
  await expect(page.getByText('파일을 저장했어요')).toBeVisible();
});

test('계정 삭제(S-18b) → 로그아웃, 다시 로그인하면 삭제 취소', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  myStock(db);
  await page.goto('/settings/data');
  await page.getByRole('button', { name: /계정 삭제/ }).click();
  await expect(page).toHaveURL(/\/settings\/data\/delete$/);
  // 2026-12-30 승인 시안: 한 화면 입력(머리 제목 + 묶음 “계정을 삭제하면”), 아래 ‘데이터 내보내기’ 보조 + 빨간 삭제
  await expect(page.getByRole('heading', { name: '계정 삭제' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '계정을 삭제하면' })).toBeVisible();
  await expect(page.locator('.hg-stickybar--pair .hg-btn--secondary')).toHaveText(
    '데이터 내보내기',
  );
  await expect(page.getByText('내 명의 항목 1개는 지워져요')).toBeVisible();
  await expect(page.getByText('같이 쓰던 데이터도 모두 지워져요')).toBeVisible();
  await expect(page.getByText('30일 안에 다시 로그인하면 복구돼요')).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '카카오로 확인하고 삭제' }).click();
  const dialog = page.getByRole('alertdialog', { name: '계정을 삭제할까요?' });
  await expect(dialog).toBeVisible();
  await axe(page);
  await dialog.getByRole('button', { name: '계정을 삭제할게요' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByText('계정 삭제 요청을 받았어요. 11월 6일까지 다시 로그인하면 취소할 수 있어요'),
  ).toBeVisible();
  expect(db.me.status).toBe('deletion_requested');
});

test('삭제 요청한 계정으로 다시 로그인: 계정 삭제를 취소할까요?', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.me.status = 'deletion_requested';
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '계정 삭제를 취소할까요?' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '취소하고 계속 쓰기' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(db.me.status).toBe('active');
});

test('도움말(S-20) 검색 → 문의하기(S-19a) → 내 문의, 열람 동의(S-19b)', async ({ page }, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /도움말/ }).click();
  await expect(page).toHaveURL(/\/settings\/help$/);
  // 기본은 ‘자주 묻는 질문’ 탭(대표 5개) + 묶음 탭 5개(2026-11-23 칩 → 밑줄 탭)
  await expect(page.getByRole('tab', { name: '자주 묻는 질문', selected: true })).toBeVisible();
  await page.getByRole('button', { name: '통장을 연결하지 않나요?' }).click();
  await expect(page.getByText(/통장·카드 연동 없이 직접 입력해요/)).toBeVisible();
  await axe(page);
  const search = page.getByRole('searchbox', { name: '자주 묻는 질문에서 찾기' });
  await search.fill('초대 코드');
  await expect(page.getByRole('button', { name: '파트너는 어떻게 초대하나요?' })).toBeVisible();
  await search.fill('우주선');
  await expect(page.getByText('찾는 답이 없어요')).toBeVisible();
  // 2026-11-20 안내는 회색 한 줄, ‘문의하기’는 아래 상자 줄 하나(오렌지 채움 버튼 없음).
  // 2026-11-30 ‘글꼴 하나일 때 위계’: 설명 문장은 slate → stone(DESIGN.md 강약 기준 8번)
  if (info.project.name === 'light')
    await expect(page.getByText('찾는 답이 없어요')).toHaveCSS('color', 'rgb(104, 105, 107)');
  await expect(page.getByRole('button', { name: '문의하기' })).toHaveCount(1);
  await expect(page.locator('.hg-btn--primary')).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '문의하기' }).click();

  // 문의하기
  await expect(page).toHaveURL(/\/settings\/help\/inquiry$/);
  // 2026-12-30 승인 시안: 한 화면 입력 — 묶음 ‘분류’(한 줄 + 시트) ‘내용’, 보조 문구 없음
  await expect(page.getByRole('heading', { name: '문의하기' })).toBeVisible();
  await expect(page.getByText('금액이나 계좌번호는 입력하지 않아도 돼요')).toHaveCount(0);
  await page.getByRole('button', { name: /^분류,/ }).click();
  await page
    .getByRole('dialog', { name: '분류' })
    .getByRole('radio', { name: '우리 둘 연결' })
    .click();
  await page.getByLabel('내용').fill('예빈이 합류 코드를 넣었는데 연결이 안 돼요');
  await axe(page);
  await page.getByRole('button', { name: '보내기' }).click();
  await expect(page.getByText('문의 #A-10001를 받았어요')).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/help\/inquiries$/);
  // 2026-11-24 구역 5: S-19a ‘문의하기’는 맨 아래 고정 주 버튼 하나
  await expect(page.locator('.hg-stickybar .hg-btn--primary')).toHaveText('문의하기');
  expect(db.inquiries[0]?.attach).toMatchObject({ couple_state: 'connected', platform: 'web' });

  // 운영자 답변과 열람 요청이 왔다고 치고
  Object.assign(db.inquiries[0] ?? {}, {
    status: 'waiting_user',
    access_request: [
      {
        id: 'ar-1',
        status: 'requested',
        scope: ['income_spend'],
        raw_amount: false,
        expires_at: null,
      },
    ],
  });
  (db.inquiries[0]?.inquiry_message as unknown[]).push({
    id: 'm-admin',
    author: 'admin',
    body: '확인해 볼게요',
    created_at: '2026-10-07T03:00:00Z',
  });
  await page.reload();
  await page.getByRole('button', { name: /문의 #A-10001/ }).click();
  await expect(page.getByText('확인해 볼게요')).toBeVisible();
  await page.getByRole('button', { name: '확인하기' }).click();
  await expect(page.getByText('동의하면 24시간만 봐요')).toBeVisible();
  await expect(page.getByText('월 수입·지출 화면')).toBeVisible();
  await expect(page.getByText('금액은 구간으로')).toBeVisible();
  // 보지 않아요 칩은 기획서 그대로(25 S-19b 3번, S11-09)
  for (const chip of ['메모', '가족 정보', '사진', '숨긴 항목'])
    await expect(page.locator('.hg-badge', { hasText: chip }).first()).toBeVisible();
  await expect(page.getByText('용돈 내역')).toHaveCount(0);
  await axe(page);
  // S-19b: 보조 ‘거절할게요’ + 주 ‘동의해요’가 아래 고정 한 쌍
  await expect(page.locator('.hg-stickybar').getByRole('button')).toHaveText([
    '거절할게요',
    '동의해요',
  ]);
  await page.getByRole('button', { name: '동의해요' }).click();
  await expect(page.getByText('운영자가 확인하고 있어요')).toBeVisible();
  await page.getByRole('button', { name: '지금 그만 보게 하기' }).click();
  await expect(page.getByText('이제 운영자는 볼 수 없어요')).toBeVisible();
});

test('보안(S-15, 웹): 로그인된 기기, 기기별 로그아웃, 모든 기기에서 로그아웃', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.sessions.push({
    id: 's-win',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537',
    created_at: '2026-09-01T00:00:00Z',
    last_used_at: '2026-10-03T00:00:00Z',
    current: false,
  });
  await open(page, info.project.name === 'narrow');
  await page.getByRole('button', { name: /보안/ }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(page.getByText('지금 이 기기')).toBeVisible();
  await expect(page.getByText('Chrome(Windows)')).toBeVisible();
  await expect(page.getByText('10월 3일에 마지막으로 썼어요')).toBeVisible();
  // 웹은 기기 목록만(앱 잠금 없음)
  await expect(page.getByRole('switch', { name: '앱 잠금' })).toHaveCount(0);
  // 2026-11-23: 모든 기기에서 로그아웃은 판 없는 빨간 글자 버튼(15/400, 누르는 칸 44px 이상)
  const logoutAll = page.getByRole('button', { name: '모든 기기에서 로그아웃' });
  await expect(logoutAll).toHaveClass(/hg-btn--danger-plain/);
  // 화면 들어오는 움직임 중에는 소수점이 생겨 반올림(43.99998 → 44)
  expect(Math.round((await logoutAll.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await axe(page);
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByText('그 기기에서 로그아웃했어요')).toBeVisible();
  await expect(page.getByText('Chrome(Windows)')).toHaveCount(0);
  await page.getByRole('button', { name: '모든 기기에서 로그아웃' }).click();
  // 2026-11-24 확인 대화상자: 취소하면 그대로, ‘로그아웃할게요’면 로그아웃
  const ask = page.getByRole('alertdialog', { name: '모든 기기에서 로그아웃할까요?' });
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: '취소' }).click();
  await expect(page).toHaveURL(/\/settings\/security/);
  await page.getByRole('button', { name: '모든 기기에서 로그아웃' }).click();
  await page.getByRole('button', { name: '로그아웃할게요' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('새 기기 알림(A-08): 나예요 → 홈, 내가 아니에요 → 그 기기 로그아웃 → S-15', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.sessions.push({
    id: 's-new',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537',
    created_at: '2026-10-07T01:00:00Z',
    last_used_at: '2026-10-07T01:00:00Z',
    current: false,
  });
  await page.goto('/new-device/s-new');
  await expect(page.getByRole('heading', { name: '새 기기에서 로그인했어요' })).toBeVisible();
  await expect(page.getByText(/Chrome\(Windows\)/)).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: '나예요' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/new-device/s-new');
  await page.getByRole('button', { name: '내가 아니에요' }).click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  await expect(page.getByText(/보안도 확인해 주세요/)).toBeVisible();
  await expect(page.getByText('Chrome(Windows)')).toHaveCount(0);
});

// 로그인한 그 기기에서 A-08을 열면(지금 세션) 응답 버튼 대신 안내 + ‘확인’ 하나 → 홈(2026-11-26)
test('새 기기 알림(A-08): 지금 쓰고 있는 이 기기면 안내 + 확인 하나 → 홈', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/new-device/s-this');
  await expect(page.getByRole('heading', { name: '새 기기에서 로그인했어요' })).toBeVisible();
  await expect(page.getByText('지금 쓰고 있는 이 기기예요')).toBeVisible();
  await expect(page.getByRole('button', { name: '내가 아니에요' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '나예요' })).toHaveCount(0);
  await axe(page);
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(db.sessions.map((x) => x.id)).toContain('s-this');
});

test('약관 개정 재동의(A-05r): 바뀐 필수 항목만 → 들어오려던 화면으로, 마케팅 2년 재확인', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.pendingTerms = [
    { kind: 'terms', version: 'v2' },
    { kind: 'marketing', version: '' },
  ];
  await page.goto('/settings/security');
  await expect(page).toHaveURL(/\/terms\/update$/);
  await expect(page.getByRole('heading', { name: '바뀐 약관을 확인해 주세요' })).toBeVisible();
  await expect(page.getByText('[필수] 개인정보 수집·이용')).toHaveCount(0);
  await axe(page);
  const go = page.getByRole('button', { name: '동의하고 계속하기' });
  await expect(go).toBeDisabled();
  await page
    .getByRole('checkbox', { name: /이용약관/ })
    .first()
    .click();
  await go.click();
  await expect(page).toHaveURL(/\/settings\/security$/);
  expect(db.pendingTerms).toEqual([]);

  // 마케팅만 남은 경우
  db.pendingTerms = [{ kind: 'marketing', version: '' }];
  await page.goto('/calendar/list');
  await expect(page.getByRole('heading', { name: '마케팅 정보를 계속 받을까요?' })).toBeVisible();
  await page.getByRole('button', { name: '그만 받을게요' }).click();
  await expect(page).toHaveURL(/\/calendar$/);
});

test('연결 해제 요청 받음(S-12d) 오프라인: ‘해제할게요’ 비활성 + 이유 한 줄(S3-08)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, { couple_state: 'unlink_pending' });
  db.unlinks.push({
    id: 'u1',
    space_id: 'space-1',
    requested_by: 'yebin',
    requested_at: '2026-10-05T01:00:00Z',
    deadline: '2026-10-19',
    ratio: 50,
    plan: [],
    status: 'pending',
    cancelled_at: null,
    confirmed_at: null,
  });
  await page.goto('/settings/couple/unlink/review');
  const go = page.getByRole('button', { name: '해제할게요' });
  await expect(go).toBeEnabled();
  await goOffline(page);
  await expect(go).toBeDisabled();
  await expect(page.getByText('인터넷에 연결되면 할 수 있어요')).toBeVisible();
  await axe(page);
  await goOnline(page);
  await expect(go).toBeEnabled();
});

// QA 11구간(2026-11-12)
test('가이드(S-01·S-03): 대화 카드 줄 없음, 월 수입 합치기 적용은 월 수입 계획, 끝 고지(S11-01, S11-12)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.checklistDone = [];
  await page.goto('/settings/guides');
  const topic = page.getByRole('button', {
    name: '월 수입 합치기 월 수입 합치기, 어디까지 할까요',
  });
  await expect(topic).toBeVisible();
  await expect(page.getByText('우리 둘 대화 카드 다시 보기')).toHaveCount(0);
  // 2026-12-30 UX 검수: 단계별 체크리스트 묶음 제목은 ‘… 체크리스트’(W-02 ‘월 수입날 확인 목록’이라 부르지 않음)
  await expect(
    page.getByRole('heading', { name: /체크리스트(가 없어요)?$/ }).first(),
  ).toBeVisible();
  await expect(page.getByText(/월 수입날 확인 목록/)).toHaveCount(0);
  await axe(page);
  await topic.click();
  await expect(
    page.getByText('입력한 숫자로 계산한 참고 정보예요. 투자·금융 자문이 아니에요'),
  ).toBeVisible();
  await page.getByRole('button', { name: /우리에게 적용하기/ }).click();
  // 월 수입 계획 화면으로(2026-12-07 ADR 0013: 템플릿이 있으면 그 영수증 /:id, 없으면 보관함 /salary/plan).
  // 예전엔 useEnsureSplit이 그 자리에서 템플릿을 만들어 늘 영수증이었음
  await expect(page).toHaveURL(/\/salary\/plan(\/[^/?#]+)?$/);
});

test('계정 삭제(S-18b) ‘데이터 내보내기’ → 내보내면 S-18b로 돌아옴(S11-13)', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings/data/delete');
  await page.getByRole('button', { name: '데이터 내보내기' }).click();
  await expect(page).toHaveURL(/\/settings\/data\/export\?from=delete$/);
  await expect(page.getByRole('button', { name: '내보내기', exact: true })).toBeVisible();
  // 웹 본인 확인(다시 로그인) 뒤 돌아온 것처럼
  const dl = page.waitForEvent('download');
  await page.goto('/settings/data?export=joint&format=csv&from=delete');
  await dl;
  await expect(page).toHaveURL(/\/settings\/data\/delete$/);
  await expect(page.getByText('파일을 저장했어요')).toBeVisible();
});

test('내 정보(S-11): 로그인 줄은 이름 ‘로그인’ + 값 제공자 칩 + 보조 줄 이메일, 사진은 고정(2026-12-28)', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  await page.goto('/settings/me');
  // 2026-12-03 ‘설정 기준’: 이메일이 이름 자리(17px)를 차지하지 않고 보조 줄 13으로 내려감
  const login = page.locator('.hg-listrow', { hasText: '로그인' });
  await expect(login.locator('.hg-listrow__label')).toHaveText('로그인');
  await expect(login.locator('.hg-listrow__sub')).toHaveText('chanwoo@kakao.example');
  // 제공자는 값 자리에 칩으로(2026-12-03 사용자 결정 “원래처럼 칩으로 보이는 게 괜찮았는데”)
  await expect(login.locator('.hg-listrow__value .hg-badge')).toHaveText('카카오');
  // 2026-12-28 사용자 결정 ‘프로필 사진 직접 등록 제거, 지정된 사진으로 고정’
  await expect(page.getByRole('button', { name: '사진 고르기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '사진 지우기' })).toHaveCount(0);
  await axe(page);
});

test('내 정보(S-11) 개선(2026-12-30): 고양이는 이름 줄 왼쪽, 알림 이메일은 보조 줄 줄바꿈, 출생연도, 월 수입이 두 사람 사이보다 먼저', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  const long = 'chanwoo.family.notifications.for.our.money@example.com';
  db.me.notify_email = long;
  Object.assign(db.space ?? {}, { wedding_date: '2026-05-23', dating_start_date: '2023-03-12' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/settings/me');

  // 고정 고양이 40은 이름 줄 앞 칸(꾸밈이라 화면 읽기 이름에 안 들어감)
  const name = page.getByRole('button', { name: /^이름/ });
  await expect(name.locator('.hg-avatar--lg')).toHaveCSS('width', '40px');
  await expect(name.locator('.hg-avatar')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.hg-avatar--xl')).toHaveCount(0);

  // 알림 이메일: 값 자리가 아니라 이름 아래 보조 줄, 길면 자르지 않고 줄바꿈
  const email = page.getByRole('button', { name: /^알림 이메일/ });
  await expect(email.locator('.hg-listrow__value')).toHaveCount(0);
  const sub = email.locator('.hg-listrow__sub');
  await expect(sub).toHaveText(long);
  await expect(sub).toHaveClass(/hg-listrow__sub--wrap/);
  expect(await sub.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect((await sub.boundingBox())?.height ?? 0).toBeGreaterThan(20);

  // 순서: 이름 → 로그인 → 알림 이메일 → 출생연도 → 나(내 월 수입) → … → 두 사람 사이 → 결혼한 날 → 연애를 시작한 날 → 로그아웃
  const labels = await page.locator('main .hg-listrow__label').allInnerTexts();
  const at = (re: RegExp) => labels.findIndex((t) => re.test(t));
  const order = [
    /^이름$/,
    /^로그인$/,
    /^알림 이메일$/,
    /^출생연도$/,
    /^나/,
    /^두 사람 사이$/,
    /^결혼한 날$/,
    /^연애를 시작한 날$/,
    /^로그아웃$/,
  ].map(at);
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  const salaryHead = page.getByRole('heading', { name: '월 수입', exact: true });
  const pair = page.getByRole('button', { name: /^두 사람 사이/ });
  const headY = (await salaryHead.boundingBox())?.y ?? Infinity;
  const pairY = (await pair.boundingBox())?.y ?? -Infinity;
  expect(headY).toBeLessThan(pairY);

  // 날짜: 보이는 꼴은 앱 공통, 화면 읽기 이름은 긴 꼴
  const wedding = page.getByRole('button', { name: /^결혼한 날/ });
  await expect(wedding).toContainText('2026. 5/23(토)');
  await expect(wedding).toHaveAccessibleName(/2026년 5월 23일/);
  const dating = page.getByRole('button', { name: /^연애를 시작한 날/ });
  await expect(dating).toContainText('2023. 3/12(일)');
  await expect(dating).toHaveAccessibleName(/2023년 3월 12일/);

  // 가는 곳은 그대로
  await email.click();
  await expect(page).toHaveURL(/\/settings\/me\/email$/);
  await page.goto('/settings/me');
  await page.getByRole('button', { name: /^출생연도/ }).click();
  await expect(page).toHaveURL(/\/settings\/me\/birth-year$/);
  await page.goto('/settings/me');
  await axe(page);
});
