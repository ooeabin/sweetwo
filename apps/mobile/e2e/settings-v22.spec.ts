import { test, expect, type Page } from '@playwright/test';
import { axe as runAxe } from './axe';
import { fakeBridge } from './fake-bridge';
import { mockOnboarding, mockV22Settings, seed, YEBIN } from './mocks';
import { fillAmount } from './form';
import { setYearMonth } from './wheel';

// v2.2 PR 11 공개·관계·설정(25 ‘설정 v2.2’, 20 W-01b·W-01c, 08 2·4·6장). 찬우(시작한 사람, 이 기기)와 합류한 예빈.
// 예빈이 보낸 요청·제안은 흉내 서버에 넣어 두고 찬우가 답함.

const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
const NOW = new Date('2026-10-07T10:00:00+09:00');

/** 찬우(각자, 350만, 25일) + 예빈 합류(10일). 내 집 마련 저금 줄은 이번 달 확인함 */
async function connected(page: Page) {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  Object.assign(db.space ?? {}, {
    couple_state: 'connected',
    partner_nickname: '예빈',
  });
  db.partner = {
    id: YEBIN,
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: null,
    payday: 10,
    payday_last: false,
    allowance: null,
  };
  const line = (db.checklists[0]?.pay_check_line as Record<string, unknown>[]).find(
    (l) => l.goal_id === 'goal-h',
  );
  if (line) Object.assign(line, { state: 'checked', checked_by: db.me.id });
  const v = await mockV22Settings(page, db, NOW);
  return { db, v };
}

test('내 월 수입(S-11c): 다음 달부터 + 언제까지 → 예약 표시(S-11) → 취소', async ({ page }) => {
  const { db, v } = await connected(page);
  await page.goto('/settings/me/salary');
  // 공개 고지 한 줄과 ‘바꾸기’ 없음(2026-12-01)
  await expect(page.getByText('월 수입은 파트너와 같이 봐요')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '바꾸기' })).toHaveCount(0);
  await fillAmount(page, '한 달 실수령액은 얼마예요?', 1_600_000);
  await page.getByRole('button', { name: '다음 달(11월)' }).click();
  await page.getByRole('switch', { name: '종료월 지정' }).click();
  await axe(page);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('2026년 11월부터 바꿀게요')).toBeVisible();
  expect(db.me.monthly_income).toBe(3_500_000);
  expect(v.salaryChanges[0]).toMatchObject({ effective_from: '2026-11-01', amount: 1_600_000 });
  await expect(page.getByText(/2026년 11월부터 1,600,000원/)).toBeVisible();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.getByText('월 수입 변경을 취소했어요')).toBeVisible();
  expect(v.salaryChanges[0]?.cancelled_at).toBeTruthy();
});

test('내 월 수입(S-11c): 이번 달부터면 월 수입날(25일) 전이어도 바로 적용 → “월 수입을 바꿨어요”', async ({
  page,
}) => {
  const { db, v } = await connected(page);
  await page.goto('/settings/me/salary');
  await fillAmount(page, '한 달 실수령액은 얼마예요?', 3_000_000);
  await page.getByRole('button', { name: '이번 달(10월)' }).click();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('월 수입을 바꿨어요')).toBeVisible();
  expect(v.salaryChanges[0]).toMatchObject({ effective_from: '2026-10-01', amount: 3_000_000 });
  expect(v.salaryChanges[0]?.applied_at).toBeTruthy();
  expect(db.me.monthly_income).toBe(3_000_000);
  await expect(page.getByText(/2026년 10월부터/)).toHaveCount(0);
});

test('내 월 수입(S-11c) 개선안: 바뀐 게 없으면 저장 꺼짐, 시작 달 칩 셋(직접 선택 → 연·월 시트 → 칩에 “2027년 1월”, 다시 고르기), 시작 달 한 줄 없음', async ({
  page,
}) => {
  const { v } = await connected(page);
  await page.goto('/settings/me/salary');
  await expect(page.getByRole('heading', { name: '월 실수령액' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '월 수입일' })).toBeVisible();
  const save = page.getByRole('button', { name: '저장하기' });
  await expect(save).toBeDisabled();
  // 매달 달라요를 켰다 끄면 다시 저장된 값과 같아 꺼짐
  const variable = page.getByRole('checkbox', { name: '매달 달라요' });
  await variable.click();
  await expect(save).toBeEnabled();
  await variable.click();
  await expect(save).toBeDisabled();

  await fillAmount(page, '한 달 실수령액은 얼마예요?', 4_000_000);
  await expect(page.getByRole('heading', { name: '이 금액을 언제부터 적용할까요?' })).toBeVisible();
  const chips = page.getByRole('group', { name: '언제부터' });
  await expect(chips.getByRole('button', { name: '이번 달(10월)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // 칩과 겹치던 시작 달 연·월 한 줄은 없음
  await expect(page.getByRole('button', { name: /^언제부터, / })).toHaveCount(0);
  await chips.getByRole('button', { name: '직접 선택' }).click();
  await setYearMonth(page, 2027, 1);
  await page.getByRole('dialog').getByRole('button', { name: '2027년 1월 선택' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const custom = chips.getByRole('button', { name: '2027년 1월' });
  await expect(custom).toHaveAttribute('aria-pressed', 'true');
  await expect(chips.getByRole('button', { name: '이번 달(10월)' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  // 다시 눌러 다른 달로
  await custom.click();
  await setYearMonth(page, 2027, 3);
  await page.getByRole('dialog').getByRole('button', { name: '2027년 3월 선택' }).click();
  await expect(chips.getByRole('button', { name: '2027년 3월' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // 종료월 지정: 끝 달 한 줄과 오류 검사는 그대로
  await page.getByRole('switch', { name: '종료월 지정' }).click();
  await expect(page.getByRole('button', { name: /^언제까지, / })).toBeVisible();
  await axe(page);
  await save.click();
  await expect(page.getByText('2027년 3월부터 바꿀게요')).toBeVisible();
  expect(v.salaryChanges[0]).toMatchObject({ effective_from: '2027-03-01', amount: 4_000_000 });
});

test('내 월 수입(S-11c) 월 수입날 고르기(A안): 저장된 25일은 칩, 직접 입력한 날은 저장되고 다시 열면 직접 입력하기 칸, 말일 칩, 범위 오류는 저장 막음', async ({
  page,
}) => {
  const { db } = await connected(page);
  await page.goto('/settings/me/salary');
  await expect(page.locator('.hg-wheel')).toHaveCount(0);
  const chips = page.getByRole('radiogroup', { name: '월 수입날' });
  const custom = page.getByRole('textbox', { name: '다른 날 직접 입력하기' });
  await expect(chips.getByRole('radio', { name: '25일' })).toBeChecked();
  await expect(custom).toHaveValue('');
  await custom.fill('45');
  await expect(page.getByText('1~31 사이로 입력해 주세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '저장하기' })).toBeDisabled();
  await custom.fill('12');
  await expect(chips.getByRole('radio', { name: '25일' })).not.toBeChecked();
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('월 수입을 바꿨어요')).toBeVisible();
  expect(db.me.payday).toBe(12);
  await page.goto('/settings/me/salary');
  await expect(page.getByRole('textbox', { name: '다른 날 직접 입력하기' })).toHaveValue('12');
  await page.getByRole('radio', { name: '말일' }).click();
  await expect(page.getByRole('textbox', { name: '다른 날 직접 입력하기' })).toHaveValue('');
  await axe(page);
  await page.getByRole('button', { name: '저장하기' }).click();
  await expect(page.getByText('월 수입을 바꿨어요')).toBeVisible();
  expect(db.me.payday_last).toBe(true);
});

test('알림 종류(S-14): 연결되면 ‘같이 쓰는 걸 바꿨을 때’·‘월간 요약’ 켬, ‘내 용돈’ 줄 없음(18 P-11 v3)', async ({
  page,
}) => {
  await connected(page);
  await page.goto('/settings/notifications');
  const card = page.getByRole('region', { name: '알림 종류' });
  await expect(card.getByRole('switch', { name: '내 용돈이 바뀌었을 때' })).toHaveCount(0);
  await expect(
    card.getByRole('switch', { name: '예빈님이 같이 쓰는 걸 바꿨을 때' }),
  ).toHaveAttribute('aria-checked', 'true');
  // 2026-12-31 승인 시안: ‘매달 우리 둘 소식’ → ‘월간 요약’, ‘진행 소식’ → ‘저축·투자 소식’
  await expect(card.getByRole('switch', { name: '월간 요약' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(card.getByRole('switch', { name: '월간 요약' })).toHaveAccessibleDescription(
    '수입일 다음 날, 수입 체크와 다가올 일정을 알려 드려요.',
  );
  await expect(card.getByRole('switch', { name: '저축·투자 소식' })).toHaveAccessibleDescription(
    '확인할 항목이 없는 달에는 수입일에 알려 드려요.',
  );
  await axe(page);
});

// 2026-12-31 승인 시안: 수입일이 없는 사람(payday_none)은 매달 1일 문구 그대로
test('알림 종류(S-14): 수입일이 없으면 저축·투자 소식·월간 요약 보조 문구는 매달 1일', async ({
  page,
}) => {
  const { db } = await connected(page);
  db.me.payday_none = true;
  await page.goto('/settings/notifications');
  const card = page.getByRole('region', { name: '알림 종류' });
  await expect(card.getByRole('switch', { name: '저축·투자 소식' })).toHaveAccessibleDescription(
    '매달 1일, 저축·투자 소식을 알려 드려요',
  );
  await expect(card.getByRole('switch', { name: '월간 요약' })).toHaveAccessibleDescription(
    '매달 1일, 이번 달 수입 체크와 다가올 일정을 알려 드려요',
  );
});

test('보안(S-15): 꺼져 있으면 ‘앱 잠금’ 스위치 + 아래 보조 한 줄, 켜면 A-06', async ({ page }) => {
  await connected(page);
  await fakeBridge(page, { signedIn: true, pin: null });
  await page.addInitScript(() => localStorage.setItem('sweetwo.pin-asked', '1'));
  await page.goto('/settings/security');
  await expect(page.getByText('열 때 PIN 6자리를 물어요')).toHaveCount(1);
  // 맨 위 권장 줄과 ‘켜기’ 버튼은 없음(2026-11-24 구역 5)
  await expect(page.getByRole('button', { name: '켜기', exact: true })).toHaveCount(0);
  await axe(page);
  await page.getByRole('switch', { name: '앱 잠금' }).click();
  await expect(page).toHaveURL(/next=\/settings\/security/);
});

test('S-11 월 수입 관리 방식 줄 없음, 체크리스트 만드는 날은 연결됐을 때(25 S-11 v3)', async ({
  page,
}) => {
  await connected(page);
  await page.goto('/settings/me');
  await expect(page.getByText('월 수입 관리 방식')).toHaveCount(0);
  // 2026-12-28 사용자 결정 ‘이 기능 이제 필요 없잖아’: 확인 목록 일정과 함께 이 줄도 없앴다
  await expect(page.getByText('월 수입날 확인 목록 만드는 날')).toHaveCount(0);
});

test('빠른 금액 칩(S-11c): 3,500,000에서 +100만은 4,500,000(지금 값에 더함, 2026-11-24)', async ({
  page,
}) => {
  await connected(page);
  await page.goto('/settings/me/salary');
  const label = '한 달 실수령액은 얼마예요?';
  const narrow = (page.viewportSize()?.width ?? 1280) < 768;
  await fillAmount(page, label, 3_500_000);
  const chip = page.getByRole('button', { name: '+100만', exact: true });
  // 좁은 창은 칩이 금액 버튼 아래에 있고 이름에 지금 금액이 들어감, 넓은 창은 입력 칸 값
  const value = () =>
    narrow
      ? page.getByRole('button', { name: new RegExp(`^${label.replace('?', '\\?')},`) })
      : page.getByLabel(label, { exact: true });
  const has = async (text: RegExp) =>
    narrow ? expect(value()).toHaveAccessibleName(text) : expect(value()).toHaveValue(text);
  await has(/3,?500,?000/);
  await chip.click();
  await has(/4,?500,?000/);
  await chip.click();
  await has(/5,?500,?000/);
});

test('위젯 설정(S-22): 금액 보이기는 기기에 저장(기본 꺼짐), 저축·투자는 대표 또는 고른 항목, 브리지가 없으면 줄이 없음', async ({
  page,
}, info) => {
  const { db } = await connected(page);
  await fakeBridge(page, { signedIn: true, widgetSettings: true });
  await page.goto('/settings');
  await page.getByRole('button', { name: /^위젯/ }).click();
  await expect(page).toHaveURL(/\/settings\/widgets$/);
  const sw = page.getByRole('switch', { name: '위젯에 금액 보이기' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  // 2026-12-31 승인 시안: 토글 아래 도움말은 스위치 켬·끔에 따라(앱 금액 가리기가 꺼져 있을 때)
  await expect(sw).toHaveAccessibleDescription('이 기기의 위젯에는 금액을 숨겨요.');
  await axe(page);
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toHaveAccessibleDescription('이 기기의 위젯에 금액이 표시돼요.');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __fb: { widgetSettings: { showAmounts: boolean } } }).__fb
            .widgetSettings.showAmounts,
      ),
    )
    .toBe(true);
  // 저축·투자: 기본은 ‘자동 선택’(2026-12-31 승인 시안, 예전 ‘대표 저축·투자’, core pickHeroes 매달 금액이 큰 순)
  const auto = page.getByRole('radio', { name: /^자동 선택/ });
  await expect(auto).toBeChecked();
  await expect(page.getByText('매달 넣는 금액이 가장 큰 항목이에요.')).toBeVisible();
  await expect(page.getByText('대표 저축·투자')).toHaveCount(0);
  const target = db.goals.find((g) => g.target_amount && !g.bundle_id);
  if (target) {
    await page.getByRole('radio', { name: new RegExp(String(target.name)) }).click();
    await expect.poll(() => db.me.widget_goal_id).toBe(target.id);
    await auto.click();
    await expect.poll(() => db.me.widget_goal_id).toBeNull();
  }
  if (info.project.name === 'light') await axe(page);
});

// 2026-12-31 승인 시안: 앱 금액 가리기가 켜져 있으면 스위치와 상관없이 그 안내가 먼저. 후보 금액은 ••• 그대로
test('위젯 설정(S-22): 앱에서 금액을 가리면 도움말은 ‘앱에서 금액을 가려…’, 후보 금액 가림', async ({
  page,
}) => {
  await connected(page);
  await fakeBridge(page, { signedIn: true, widgetSettings: true });
  await page.goto('/settings');
  await page.getByRole('switch', { name: /금액 가리기/ }).click();
  await expect(page.getByRole('switch', { name: /금액 가리기/ })).toBeChecked();
  await page.getByRole('button', { name: /^위젯/ }).click();
  const sw = page.getByRole('switch', { name: '위젯에 금액 보이기' });
  await expect(sw).toHaveAccessibleDescription('앱에서 금액을 가려 위젯에도 표시되지 않아요.');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toHaveAccessibleDescription('앱에서 금액을 가려 위젯에도 표시되지 않아요.');
  await expect(page.locator('main')).not.toContainText(/\d원/);
  await axe(page);
});

test('위젯 설정(S-22): 브리지가 없으면 S-10에 위젯 줄이 없고 주소로 들어가도 설정으로 돌아감', async ({
  page,
}) => {
  await connected(page);
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: /^위젯/ })).toHaveCount(0);
  await page.goto('/settings/widgets');
  await expect(page).toHaveURL(/\/settings$/);
});
