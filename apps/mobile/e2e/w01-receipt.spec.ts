import { goOffline, goOnline } from './offline';
import { test, expect, type Locator, type Page, type Route } from '@playwright/test';
import { fillAmount, formQuestion, pickName } from './form';
import { axe as runAxe } from './axe';
import { type MemDb, mockOnboarding, seed } from './mocks';
import { planAction, planFoot, planItems, planSave, planSaveNow } from './plan-menu';

// W-01 월 수입 계획 영수증(20 W-01, 2026-11-09): 별도 화면(/salary/plan, 2026-11-18 구간 탭 없앰), 줄마다 바로 저장(2026-12-04 되돌리기 없음),
// 지출 추가 칩, 기본 줄 지우기, 편집 모드 순서(키보드), 파트너 탭 보기만, 합쳐서(두 Avatar, 합), 모자람, 공유(브라우저 = 내려받기),
// 금액 가리기. 찬우(시작) 350만 원 25일, 저금 청약 44만·내 집 마련 95만, 지출 고정지출 88만·식비(생활비 묶음) 88만·용돈 35만.
const NOW = new Date('2026-10-07T10:00:00+09:00');
const axe = async (page: Page) => {
  const r = await runAxe(page);
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
};
// 2026-11-28 생활비·고정지출 기본 줄 없앰: 시드의 그 자리는 칩 줄 ‘식비’('living')·‘공과금’('fixed')으로 찾음
const isKind = (l: Record<string, unknown>, kind: string) =>
  kind === 'living'
    ? l.kind === 'custom' && l.name === '식비'
    : kind === 'fixed'
      ? l.kind === 'custom' && l.name === '공과금'
      : l.kind === kind;
const lineOf = (db: MemDb, kind: string, name?: string) =>
  db.splits[0]?.split_line.find((l) => isKind(l, kind) && (!name || l.name === name));
const waitLine = (db: MemDb, kind: string, name?: string) =>
  (db.checklists[0]?.pay_check_line as Record<string, unknown>[]).find(
    (l) => isKind(l, kind) && l.state === 'wait' && (!name || l.name === name),
  );
const listNames = (page: Page, group: string) =>
  page
    .getByRole('list', { name: group })
    .locator('.hg-receipt__name')
    .evaluateAll((els) => els.map((e) => e.firstChild?.textContent ?? ''));
// 지출 묶음은 맨 위 용돈 줄 목록(‘용돈’) + 지출 묶음(생활비 …, 2026-11-27) + 묶음 없는 줄(‘지출’): 카드 안 줄 이름을 보이는 순서대로
const names = async (page: Page, group: string) =>
  group === '지출'
    ? page
        .getByRole('region', { name: '지출', exact: true })
        .locator('.hg-receipt__name')
        .evaluateAll((els) => els.map((e) => e.firstChild?.textContent ?? ''))
    : listNames(page, group);

/** ‘+ 지출 추가’ → 바로 W-01e(선택 시트는 2026-11-30 없앰) */
async function addSpend(page: Page) {
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  // 2026-11-23: 지출 추가는 한 화면 입력(W-01e)
  await expect(page.getByRole('heading', { name: '지출 추가', level: 1 })).toBeVisible();
}

async function open(page: Page, url = '/salary/plan/current') {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  return { db, go: () => page.goto(url) };
}

test('템플릿 항목에는 추가 화면에서 쓰는 그림을 표시한다', async ({ page }) => {
  const { db, go } = await open(page);
  const goal = db.goals.find((item) => item.id === 'goal-e');
  if (!goal) throw new Error('저축·투자 테스트 항목이 없어요');
  goal.name = '목돈';
  await go();

  const row = (name: string) => page.locator('.hg-receipt__row').filter({ hasText: name });
  const art = (name: string) =>
    row(name).locator('img.hg-receipt__art, .hg-receipt__art img').first();
  await expect(art('목돈')).toHaveAttribute('src', /saving-lump/);
  await expect(art('식비')).toHaveAttribute('src', /spend-food/);
  await expect(row('내 집 마련')).toBeVisible();
  await expect(row('내 집 마련').locator('.hg-receipt__art')).toHaveCount(0);
});

/** 예빈 합류(각자): 예빈 월급 계획 생활비 68만 + 용돈 27만 */
function joinYebin(db: MemDb) {
  Object.assign(db.space ?? {}, { couple_state: 'connected', partner_nickname: '예빈' });
  db.partner = {
    id: 'yebin',
    nickname: '예빈',
    side: 'bride',
    employment: 'regular',
    monthly_income: 2_700_000,
    payday: 10,
    payday_last: false,
    allowance: 270_000,
  };
  const line = (id: string, kind: string, amount: number, sort: number) => ({
    id,
    split_id: 'split-y',
    kind,
    goal_id: null,
    user_id: kind === 'allowance' ? 'yebin' : null,
    name: null,
    amount,
    sort,
  });
  db.splits.push({
    id: 'split-y',
    owner_user_id: 'yebin',
    split_line: [line('y1', 'living', 680_000, 0), line('y2', 'allowance', 270_000, 1)],
  });
}

test('보기: 머리 제목 ‘월 수입 계획 템플릿’, 요약 카드(문장·도넛·범례), 묶음 카드(작은 이름 + 큰 합계), 머리 ‘편집’, 추가 줄, + 버튼 없음', async ({
  page,
}) => {
  const { go } = await open(page);
  await go();
  await expect(page.getByRole('heading', { name: '기본 템플릿', level: 1 })).toBeVisible();
  await expect(page.getByRole('tab', { name: '계획' })).toHaveCount(0); // 구간 탭 없음(2026-11-18)
  // 2026-11-24: 흰 바탕 + 영역 셋(요약, 저축·투자, 지출, 사이는 8px 회색 띠), 예전 영수증 카드·합계 줄·사람 원은 없음
  await expect(page.locator('.hg-frame--alt')).toHaveCount(0);
  await expect(page.locator('.hg-plancard')).toHaveCount(3);
  await expect(page.locator('.hg-receipt, .hg-receipt__row--strong')).toHaveCount(0);
  const sum = page.locator('.hg-plansum');
  await expect(sum.locator('.hg-plansum__amt')).toHaveText('3,500,000원');
  // 2026-12-16 사용자 결정으로 “월 수입의 40%를 모으고 있어요” 문장은 없앴다(월 수입을 넘겼을 때 경고만 남음)
  await expect(sum.locator('.hg-plansum__title')).toHaveCount(0);
  // 06 3-5: 139만 / 211만 / 0 → 40% / 60% / 0%
  // 2026-11-26 사용자 결정: 알약 막대 대신 도넛 + 범례. 2026-12-29 ‘W-01 요약 A안’: 도넛(64)은 월 수입 오른쪽, 범례는 비율 + 묶음 합계 표
  const donut = sum.locator('svg.hg-plansum__donut');
  await expect(page.getByRole('img', { name: '저축·투자 40%, 지출 60%, 미계획 0%' })).toBeVisible();
  await expect(donut).toHaveAttribute('role', 'img');
  await expect(sum.locator('.hg-plansum__bar')).toHaveCount(0);
  // 0%인 미계획 조각은 그리지 않음, 12시부터 저축·투자 → 지출(2026-12-03: 조각 하나 = 열린 호 하나)
  await expect(donut.locator('path')).toHaveCount(2);
  await expect(donut.locator('path').first()).toHaveClass(/hg-plansum__slice--saving/);
  await expect(donut.locator('path').first()).toHaveAttribute('d', /^M 21 8 A 13 13 0 0 1 /); // 12시에서 시작
  // 2026-12-29 ‘W-01 요약 A안’: 범례 줄 = ● + 이름 + 바로 옆 작은 회색 비율 + 오른쪽 끝 묶음 합계(원 단위 전체)
  const legend = sum.locator('.hg-plansum__legend li');
  await expect(sum.getByRole('list')).toHaveCount(1);
  // 2026-11-26: 미계획이 0원이면 범례 줄 없음
  await expect(legend).toHaveText(['저축·투자40%1,390,000원', '지출60%2,110,000원']);
  await expect(legend.locator('.hg-plansum__lpct')).toHaveText(['40%', '60%']);
  await expect(legend.locator('.hg-plansum__ltotal')).toHaveText(['1,390,000원', '2,110,000원']);
  await expect(sum.locator('.hg-plansum__lamt')).toHaveCount(0);
  await expect(sum.locator('.hg-plansum__legend--free')).toHaveCount(0);
  // 도넛 지름 64, 오른쪽 끝 = 본문 끝, 이름표 + 큰 금액 묶음과 세로 가운데. 그 아래 16에 범례 전체 폭
  const db0 = await donut.boundingBox();
  const lb0 = await sum.locator('.hg-plansum__legend').boundingBox();
  const sb0 = await sum.boundingBox();
  const salb = await sum.locator('.hg-plansum__sal').boundingBox();
  if (!db0 || !lb0 || !sb0 || !salb) throw new Error('no box');
  expect(Math.round(db0.width)).toBe(64);
  expect(Math.round(db0.x + db0.width)).toBe(Math.round(sb0.x + sb0.width));
  expect(Math.abs(db0.y + db0.height / 2 - (salb.y + salb.height / 2))).toBeLessThanOrEqual(1);
  expect(db0.x).toBeGreaterThan(
    ((await sum.locator('.hg-plansum__amt').boundingBox())?.x ?? 0) +
      ((await sum.locator('.hg-plansum__amt').boundingBox())?.width ?? 0),
  );
  expect(Math.round(lb0.y - (salb.y + salb.height))).toBe(16);
  expect(Math.round(lb0.width)).toBe(Math.round(sb0.width));
  // 저축·투자·지출 줄은 각각 최소 높이 32(2026-12-29 A안, 예전 28)
  for (const h of await legend.evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect().height),
  ))
    expect(Math.round(h)).toBe(32);
  // 비율 13/400 slate는 이름 바로 옆, 합계 15/700은 오른쪽 끝
  const pct0 = legend.first().locator('.hg-plansum__lpct');
  await expect(pct0).toHaveCSS('font-size', '13px');
  await expect(pct0).toHaveCSS('font-weight', '400');
  const total0 = legend.first().locator('.hg-plansum__ltotal');
  await expect(total0).toHaveCSS('font-size', '15px');
  await expect(total0).toHaveCSS('font-weight', '700');
  const name0 = await legend.first().locator('.hg-plansum__lname').boundingBox();
  const pb0 = await pct0.boundingBox();
  const tb0 = await total0.boundingBox();
  if (!name0 || !pb0 || !tb0) throw new Error('no box');
  expect(Math.round(pb0.x - (name0.x + name0.width))).toBe(8);
  expect(Math.round(tb0.x + tb0.width)).toBe(Math.round(sb0.x + sb0.width));
  // 그래프 전용 초록 한 계단(2026-11-26 + 2026-12-03): 저축·투자 chart-save, 지출 chart-spend, 미계획 chart-free
  const colors = await donut.locator('path').evaluateAll((els) => {
    const probe = document.createElement('i');
    document.body.append(probe);
    const tok = (n: string) => {
      probe.style.color = `var(${n})`;
      return getComputedStyle(probe).color;
    };
    const r = {
      save: getComputedStyle(els[0] as Element).stroke,
      spend: getComputedStyle(els[1] as Element).stroke,
      free: els[2] ? getComputedStyle(els[2]).stroke : null,
      tSave: tok('--chart-save'),
      tSpend: tok('--chart-spend'),
      tFree: tok('--chart-free'),
    };
    probe.remove();
    return r;
  });
  expect(colors.save).toBe(colors.tSave);
  expect(colors.spend).toBe(colors.tSpend);
  if (colors.free) expect(colors.free).toBe(colors.tFree);
  // 셋은 서로 다른 색(2026-12-03 사용자 결정 ‘미계획을 지출 색으로, 지출은 다른 색으로’)
  expect(new Set([colors.tSave, colors.tSpend, colors.tFree]).size).toBe(3);
  // 2026-11-26 ‘큰 금액 ③’: 큰 금액 28/36, 비례 숫자, 연필 없이 이름표 “월급 ›”
  await expect(sum.locator('.hg-plansum__amt')).toHaveCSS('font-size', '28px');
  await expect(sum.locator('.hg-plansum__amt')).toHaveCSS('font-variant-numeric', 'normal');
  await expect(sum.locator('.hg-plansum__pen')).toHaveCount(0);
  await expect(sum.locator('.hg-plansum__label .hg-ico')).toHaveCount(0);
  expect(await names(page, '저축·투자')).toEqual(['청약', '내 집 마련']);
  // 2026-12-16 ‘대분류끼리도 순서 바꾸기’: 묶음 차례는 고정 표가 아니라 그 묶음 첫 줄이 나온 차례
  // (시드 줄 차례가 공과금(주거) → 식비(생활비)라 주거 묶음이 먼저)
  expect(await names(page, '지출')).toEqual(['공과금', '식비', '용돈']);
  await expect(page.locator('.hg-plancard__sum')).toHaveText(['1,390,000원', '2,110,000원']);
  await expect(page.locator('.hg-fab')).toHaveCount(0);
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 머리 오른쪽 ⋯은 없고 그 자리에 ‘저장하기’(변경사항이 있을 때만 활성),
  // ⋯ 안에 있던 ‘순서 바꾸기·공유하기’는 화면 맨 아래 작은 글자 버튼으로 내렸다
  for (const n of ['편집하기', '추천값으로 다시 채우기'])
    await expect(page.getByRole('button', { name: n })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '편집', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '더 보기' })).toHaveCount(0);
  expect(await planItems(page)).toEqual(['순서 바꾸기', '공유하기']);
  // 2026-12-16 사용자 결정 “칩이나 버튼 형식이 낫겠다 사이즈는 작게”: 작은 회색 보조 버튼
  // (보이는 높이 32, 누르는 칸 44는 hg-btn--sm ::after)
  for (const el of await planFoot(page).getByRole('button').all()) {
    await expect(el).toHaveClass(/hg-btn--secondary/);
    await expect(el).toHaveClass(/hg-btn--sm/);
    expect(Math.round((await el.boundingBox())?.height ?? 0)).toBe(32);
    expect(await el.evaluate((b2) => getComputedStyle(b2, '::after').height)).toBe('44px');
  }
  // 고친 게 없으면 ‘저장하기’는 비활성
  const save = planSave(page);
  await expect(save).toHaveCount(1);
  await expect(save).toBeDisabled();
  const narrow = (page.viewportSize()?.width ?? 1280) < 768;
  const vw = page.viewportSize()?.width ?? 0;
  if (narrow) {
    await expect(
      page.locator('.hg-frame__mhead .hg-mhead__action').getByRole('button'),
    ).toBeVisible();
    const mb = await save.boundingBox();
    expect(Math.round((mb?.height ?? 0))).toBe(44);
    expect(Math.round((mb?.x ?? 0) + (mb?.width ?? 0))).toBe(vw - 8); // ‹와 좌우 대칭
  } else {
    await expect(
      page.locator('.hg-pagetitle').getByRole('button', { name: '저장하기' }),
    ).toBeVisible();
    await expect(page.locator('.hg-frame__mhead .hg-mhead__action')).toBeHidden();
  }
  await axe(page);
  await page.keyboard.press('Escape');
  // 묶음 머리: 한 줄 “저축·투자” 왼쪽 + 합계 오른쪽. 이름 17(2026-12-04 B안: 묶음 > 줄 > 소분류가 크기로 읽히게), 합계 13/400 slate
  const savingCard = page.getByRole('region', { name: '저축·투자', exact: true });
  const title = savingCard.locator('.hg-plancard__title');
  const total = savingCard.locator('.hg-plancard__sum');
  await expect(title).toHaveCSS('font-size', '17px');
  // 줄 이름은 한 단계 아래 15, 금액은 주인공이라 17
  await expect(savingCard.locator('.hg-receipt__name').first()).toHaveCSS('font-size', '15px');
  await expect(savingCard.locator('.hg-receipt__amt').first()).toHaveCSS('font-size', '17px');
  await expect(page.locator('.hg-plancard__subhead').first()).toHaveCSS('font-size', '13px');
  for (const l of [total, sum.locator('.hg-plansum__label')]) {
    await expect(l).toHaveCSS('font-size', '13px');
    await expect(l).toHaveCSS('font-weight', '400');
  }
  const box = async (l: Locator) => {
    const b = await l.boundingBox();
    if (!b) throw new Error('no box');
    return b;
  };
  const tb = await box(title);
  const sb = await box(total);
  // 2026-12-04 사용자 결정 “+ 옆 총액은 타이틀 아래에”: 합계는 제목 아래 줄(왼쪽 끝 맞춤)
  expect(sb.y).toBeGreaterThanOrEqual(tb.y + tb.height - 1);
  expect(Math.round(sb.x)).toBe(Math.round(tb.x));
  const cardBox = await box(savingCard);
  // 머리 오른쪽 끝은 ‘+’ 버튼(제목 + 합계 묶음과 세로 가운데)
  const addBox = await box(savingCard.getByRole('button', { name: '+ 저축·투자 추가' }));
  expect(Math.round(addBox.x + addBox.width)).toBe(Math.round(cardBox.x + cardBox.width));
  expect(sb.x + sb.width).toBeLessThanOrEqual(addBox.x);
  const headMid = (tb.y + sb.y + sb.height) / 2;
  expect(Math.abs(addBox.y + addBox.height / 2 - headMid)).toBeLessThanOrEqual(3);
  // 2026-12-04 사용자 결정 “묶음 머리와 아래 목록 사이에 충분한 여백”: 합계 아래 → 첫 줄 글자까지 넉넉히
  const firstRow = await box(savingCard.locator('.hg-receipt__row').first());
  expect(firstRow.y - (sb.y + sb.height)).toBeGreaterThanOrEqual(8);
  const lastRow = await box(savingCard.locator('.hg-receipt__row').last());
  expect(Math.round(cardBox.y + cardBox.height - (lastRow.y + lastRow.height))).toBe(0);
  const spendTitle = await box(
    page.getByRole('region', { name: '지출', exact: true }).locator('.hg-plancard__title'),
  );
  // 묶음 끝 → 띠: 보이는 32, 띠 8, 띠 → 다음 묶음 머리 글자 24(2026-11-27 간격 정리).
  // 2026-12-17: 저축·투자 줄 보조 줄(모은 금액)이 0원이면 없어 끝 안쪽 12가 빠진다 → 상자 사이 12
  expect(Math.round(spendTitle.y - (cardBox.y + cardBox.height))).toBe(12 + 8 + 24);
  // ‘+ … 추가’: 머리 오른쪽 + 아이콘만(회색 원 32, 글자 없음, 2026-12-03). 누르는 칸 44는 ::after
  for (const n of ['+ 저축·투자 추가', '+ 지출 추가']) {
    const add = page.getByRole('button', { name: n });
    await expect(add).toHaveClass(/hg-addrow--icon/);
    await expect(add).toHaveText('');
    await expect(add).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    const circle = await add.locator('.hg-addrow__icon').evaluate((b) => {
      const c = getComputedStyle(b);
      return [c.width, c.height, c.borderRadius];
    });
    expect(circle.slice(0, 2)).toEqual(['32px', '32px']);
    const hit = await add.evaluate((b) => {
      const c = getComputedStyle(b, '::after');
      const r = b.getBoundingClientRect();
      return [r.width - 2 * parseFloat(c.left || '0'), r.height - 2 * parseFloat(c.top || '0')];
    });
    expect(hit).toEqual([44, 44]);
  }
  // 줄 통일: 저축·투자·지출 줄 모두 ›, 오른쪽 끝 한 줄
  await expect(savingCard.locator('.hg-receipt__row .hg-receipt__go')).toHaveCount(2);
  const spendGo = page
    .getByRole('region', { name: '지출', exact: true })
    .locator('.hg-receipt__go');
  await expect(spendGo).toHaveCount(3);
  const rights = await page
    .locator('.hg-plancard .hg-receipt__go')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
  expect(new Set(rights).size).toBe(1);
  const amtRights = await page
    .locator('.hg-plancard .hg-receipt__amt')
    .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
  expect(new Set(amtRights).size).toBe(1);
  // 2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’: 보조 줄은 모은 금액뿐이고 진행 막대는 없다
  await expect(savingCard.getByText(/목표 금액/)).toHaveCount(0);
  await expect(savingCard.locator('.hg-receipt__prog')).toHaveCount(0);
  await axe(page);
  const summaryHead = page.locator('.hg-plansum__head');
  await expect(summaryHead.locator('.hg-plansum__label')).toHaveText('월 수입');
  // 2026-12-17 사용자 결정 “+랑 밑줄 경로 없애고 금액에 밑줄로 경로 만들자”: 이름표 옆 ‘+’는 없고
  // 큰 금액 자체가 수입 기록으로 가는 밑줄 길
  await expect(summaryHead.getByRole('button')).toHaveCount(0);
  const records = page.locator('.hg-plansum__amtbtn');
  await expect(records).toHaveCSS('text-decoration-line', 'underline');
  await expect(page.locator('.hg-plansum__amt')).toHaveJSProperty('tagName', 'P');
  await records.click();
  await expect(page).toHaveURL(/\/salary\/money-in\/list$/);
  await expect(page.getByRole('heading', { name: '수입 기록' })).toBeVisible();
  // 옛 주소 /salary/split → 계획, ‘이번 달’ → W-02
  await page.goto('/salary/split');
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  // 2026-11-19: W-01에는 ‘이번 달 월급 체크 ›’ 링크가 없음. W-02는 주소로
  await expect(page.getByRole('link', { name: '이번 달 수입 체크' })).toHaveCount(0);
  await page.goto('/salary');
  await expect(page.getByRole('heading', { name: '9월 수입 체크', level: 1 })).toBeVisible();
  // W-02에는 머리 링크도 저축·투자 묶음 머리도 없음
  await expect(page.getByRole('link', { name: '월 수입 계획 템플릿' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '저축·투자 목록 보기' })).toHaveCount(0);
});

test('도넛 범례(2026-12-29 요약 A안): 320·375 모두 도넛 64는 월 수입 오른쪽 + 아래 전체 폭 표, 이름 15/400 비율 13/400 합계 15/700, 긴 금액도 한 줄', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'narrow', '좁은 창 너비만');
  const { db, go } = await open(page);
  // 긴 금액(상한 999억 안): 월 수입 99,999,990,000원, 지출 식비 99,990,000,000원 → 320에서도 줄이 꺾이지 않고 오른쪽 끝 맞춤
  Object.assign(db.me, { monthly_income: 99_999_990_000 });
  Object.assign(lineOf(db, 'living') ?? {}, { amount: 99_990_000_000 });
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await go();
    const sum = page.locator('.hg-plansum');
    const donut = sum.locator('.hg-plansum__donut');
    await expect(donut).toBeVisible();
    const name = sum.locator('.hg-plansum__lname').first();
    await expect(name).toHaveCSS('font-size', '15px');
    await expect(name).toHaveCSS('font-weight', '400');
    const pct = sum.locator('.hg-plansum__lpct').first();
    await expect(pct).toHaveCSS('font-size', '13px');
    await expect(pct).toHaveCSS('font-weight', '400');
    const total = sum.locator('.hg-plansum__ltotal').first();
    await expect(total).toHaveCSS('font-size', '15px');
    await expect(total).toHaveCSS('font-weight', '700');
    const rows = await sum
      .locator('.hg-plansum__legend li')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(rows).toHaveLength(3); // 저축·투자, 지출 + 여백 아래 미계획(남은 금액 7,370,000원)
    for (const h of rows.slice(0, 2)) expect(Math.round(h)).toBe(32); // 줄 최소 높이 32
    await expect(sum.locator('.hg-plansum__legend li').nth(1)).toHaveText(
      '지출100%99,991,230,000원',
    );
    const d = await donut.boundingBox();
    const l = await sum.locator('.hg-plansum__legend').boundingBox();
    const s = await sum.boundingBox();
    const amt = await sum.locator('.hg-plansum__amt').boundingBox();
    if (!d || !l || !s || !amt) throw new Error('no box');
    expect(Math.round(d.width)).toBe(64);
    expect(Math.round(d.x + d.width)).toBe(Math.round(s.x + s.width)); // 오른쪽 끝
    expect(d.x).toBeGreaterThanOrEqual(amt.x + amt.width); // 긴 금액 오른쪽에
    expect(l.y).toBeGreaterThan(d.y + d.height); // 범례는 도넛 아래
    expect(Math.round(l.width)).toBe(Math.round(s.width)); // 전체 폭
    // 합계는 오른쪽 끝(본문 끝), 모든 줄의 끝선이 한 줄
    const rights = await sum
      .locator('.hg-plansum__ltotal')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
    expect(new Set(rights).size).toBe(1);
    expect(rights[0]).toBe(Math.round(s.x + s.width));
    // 넘치지 않음(가로 스크롤 없음)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await axe(page);
});

test('계획이 하나도 없으면: 블러 없이 미계획 0원과 월 수입 입력 안내, 빈 묶음은 ‘아직 없어요’', async ({
  page,
}) => {
  const { db, go } = await open(page);
  Object.assign(db.me, { monthly_income: 0 });
  const sp0 = db.splits[0];
  if (sp0) sp0.split_line.length = 0;
  db.goals.length = 0;
  await go();
  const sum = page.locator('.hg-plansum');
  await expect(sum.locator('.hg-plansum__amt')).toHaveText('0원'); // 월급 금액은 진짜 값
  // 2026-12-04 사용자 결정 “블러 다 빼고”: 실제 미계획 금액만 표시
  await expect(sum.locator('.hg-preview')).toHaveCount(0);
  await expect(sum.locator('.hg-plansum__donut, .hg-plansum__legend')).toHaveCount(0);
  await expect(sum.locator('.hg-plansum__table li')).toHaveText(['미계획0원']);
  await expect(sum.getByText('월 수입을 입력하면')).toBeVisible();
  await expect(sum.getByRole('button', { name: '월 수입 입력하기' })).toHaveClass(
    /hg-plan__block--soft/,
  );
  // 빈 묶음(2026-12-03 사용자 결정 “비어 있으면 블러 말고 비어 있다고 표시”): 칩·흐린 줄 없이 ‘아직 없어요’ + 추가 줄
  const saving = page.getByRole('region', { name: '저축·투자', exact: true });
  const spend = page.getByRole('region', { name: '지출', exact: true });
  for (const r of [saving, spend]) {
    await expect(r.locator('.hg-chip')).toHaveCount(0);
    await expect(r.locator('.hg-plancard__empty')).toHaveText('아직 없어요');
    await expect(r.locator('.hg-plancard__sum')).toHaveCount(0); // 합계 0원은 숨김
  }
  await expect(saving.getByRole('button', { name: '+ 저축·투자 추가' })).toBeVisible();
  await expect(spend.getByRole('button', { name: '+ 지출 추가' })).toBeVisible();
  await expect(page.locator('.hg-plancard__head .hg-addrow--icon')).toHaveCount(2); // 2026-12-03: 머리 오른쪽 + 버튼
  await expect(page.getByText('매달 나가는 지출이 있어요?')).toHaveCount(0); // 맨 위 칩 카드 없음
  await sum.getByRole('button', { name: '월 수입 입력하기' }).click();
  await expect(page.getByRole('dialog', { name: '월 수입 금액' })).toBeVisible();
  await axe(page);
});

test('금액 바꾸기: 시트 → 초안, 머리 ‘저장하기’에서 저장(되돌리기 없음), 이번 달 체크 안 한 줄도', async ({
  page,
}) => {
  const { db, go } = await open(page);
  await go();
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  const sheet = page.getByRole('dialog', { name: '식비 금액' });
  // 2026-12-04 사용자 결정: 칸 아래 “미계획 금액 n원” 줄은 없앰(월급을 넘을 때만 빨간 안내)
  await expect(sheet.getByText(/^미계획 금액/)).toHaveCount(0);
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('800000');
  // 2026-12-04 사용자 결정 “두 시트를 통일”: 이름·메모·누구 몫·지우기는 시트가 아니라 상세 화면(W-01d)
  await expect(sheet.getByLabel('항목 이름')).toHaveCount(0);
  await axe(page);
  await sheet.getByRole('button', { name: '확인' }).click();
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: 시트 확인은 초안까지만 — 화면은 바로 바뀌지만 서버는 아직 그대로
  await expect(page.getByRole('button', { name: '식비 800,000원' })).toBeVisible();
  expect(lineOf(db, 'living')?.amount).toBe(880_000);
  // 머리 ‘저장하기’가 활성(변경사항이 생겼으므로) → 누르면 그때 저장
  await expect(planSave(page)).toBeEnabled();
  await planSaveNow(page);
  expect(lineOf(db, 'living')?.amount).toBe(800_000);
  // 이번 달 체크 안 한 줄도 서버가 맞춤(sync_checklist)
  expect(waitLine(db, 'living')?.planned).toBe(800_000);
  // 2026-12-04 사용자 결정: 값 수정은 되돌리기 없이 그냥 저장
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
});

test('지출 추가: 이름 칩 → 금액 → 추가하기, 직접 추가 줄은 이름 바꾸기', async ({ page }) => {
  const { db, go } = await open(page);
  // 2026-11-26: 월급을 넘는 매달 금액은 입력에서 막힘(06 3-3). 시드는 미계획 0원이라 월급을 늘려 둠
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await go();
  await addSpend(page);
  const chips = page.getByRole('group', { name: '지출 이름' });
  // 2026-12-02 스테퍼 1단계: 주제 밑줄 탭 + 그 주제 칩(‘자주 쓰는 것’부터)
  await expect(page.getByText('1/2')).toBeVisible();
  for (const n of ['월세', '관리비', '휴대폰 요금', '보험료'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toBeVisible();
  // 시드에 이미 있는 ‘식비’·‘공과금’ 줄은 칩에서 숨김
  for (const n of ['식비', '공과금'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toHaveCount(0);
  await chips.getByRole('button', { name: '관리비' }).click();
  await expect(formQuestion(page)).toHaveText('관리비 매달 얼마씩 쓸까요?');
  // 2026-12-03 줄 설정 없앰: ‘어떻게 챙겨요?’ 고르기가 없고(미합류라 누구 몫도 없음) 금액만 남음
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '추가하기' })).toBeDisabled();
  await fillAmount(page, '매달 얼마씩?', 100000);
  // 2026-12-16 사용자 결정: 문장에 금액을 넣지 않는 고정 문구
  await expect(formQuestion(page)).toHaveText('관리비 매달 얼마씩 쓸까요?');
  await page.getByRole('button', { name: '추가하기' }).click();
  // 2026-12-16 ‘템플릿 저장 로직’: 추가도 초안까지만 — 화면에는 바로 보이고 서버는 ‘저장하기’에서
  // 2026-11-27 ‘관리비’ 칩은 주거 묶음(시드 공과금 다음)
  expect(await names(page, '지출')).toEqual(['공과금', '관리비', '식비', '용돈']);
  expect(lineOf(db, 'custom', '관리비')).toBeUndefined();
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '관리비')?.amount).toBe(100_000);
  expect(waitLine(db, 'custom', '관리비')?.planned).toBe(100_000);
  // 이미 있는 이름은 칩에서 숨김, 글자로 넣으면 막음
  await addSpend(page);
  await expect(chips.getByRole('button', { name: '관리비' })).toHaveCount(0);
  await pickName(page, '관리비');
  // 2026-12-07 사용자 결정: 0원은 못 넣으므로(칸 아래 안내 + 주 버튼 막힘) 금액을 넣고 이름 검사를 본다
  await fillAmount(page, '매달 얼마씩?', 0);
  await expect(page.getByText('0원보다 큰 금액을 넣어 주세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '추가하기' })).toBeDisabled();
  await fillAmount(page, '매달 얼마씩?', 10000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByText('이미 있는 이름이에요')).toBeVisible();
  // 2026-12-02 스테퍼: ‹는 한 겹씩(2단계 → 1단계 → 화면 닫기).
  // 2026-12-16 사용자 결정: 2/2 → 1/2은 입력한 게 있으면 확인창(‘그만둘게요’면 입력을 버리고 1단계로)
  await page.getByRole('button', { name: '뒤로' }).click();
  await page
    .getByRole('alertdialog', { name: '그만둘까요?' })
    .getByRole('button', { name: '그만둘게요' })
    .click();
  await expect(page.getByText('1/2')).toBeVisible();
  // 닫는 겹(1단계 ‹)은 묻지 않는다 — 그 겹에서 사라지는 입력이 없다
  await page.getByRole('button', { name: '뒤로' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // 2026-12-16 사용자 결정: 칩으로 만든 줄은 이름을 바꾸지 않는다(접힌 ‘항목 이름’ 줄 없음)
  await page.getByRole('button', { name: '관리비 100,000원' }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/salary\/lines\//);
  await expect(page.locator('.hg-form__fold', { hasText: '항목 이름' })).toHaveCount(0);
  await page.getByRole('button', { name: '뒤로' }).click();
  // ‘직접 정하기’ 줄(묶음 없음): 시트 → ‘상세 보기’ → 상세 화면 접힌 줄에서 이름 바꾸기(2026-12-04)
  await page.getByRole('button', { name: /^용돈 / }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await page.locator('.hg-form__fold', { hasText: '항목 이름' }).click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('찬우 용돈');
  await page.getByRole('dialog').getByRole('button', { name: '다음' }).click();
  // 2026-12-16: 상세 화면에서 고친 것은 ‘확인’으로 초안에 담고(Toast 없음) W-01에서 저장한다
  await expect(page.locator('.hg-toast')).toHaveCount(0);
  await page.getByRole('button', { name: '확인', exact: true }).click();
  await expect(page.getByRole('button', { name: /^찬우 용돈 / })).toBeVisible();
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '찬우 용돈')).toBeDefined();
});

// 2026-12-17 버그 수정: 추가 화면에서 ‘같이’를 골라도 금액이 한 칸이던 것(사람별 두 칸이 편집 W-01d에만 있었음).
// ADR 0013대로 추가(W-01e)에서도 ‘같이’면 내 몫·상대 몫 두 칸으로 받고 합을 총액으로 저장한다
test('지출 추가 ‘같이’면 금액이 내 몫·상대 몫 두 칸(2026-12-17, ADR 0013)', async ({ page }) => {
  const { db, go } = await open(page);
  joinYebin(db);
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await go();
  await addSpend(page);
  await page.getByRole('group', { name: '지출 이름' }).getByRole('button', { name: '관리비' }).click();
  await expect(formQuestion(page)).toHaveText('관리비 매달 얼마씩 쓸까요?');
  // ‘같이’를 고르면 금액이 내 몫·상대 몫 두 칸으로 갈린다. 두 칸이 생겼는지는 내 몫(찬우) 칸에
  // 사람 이름으로 금액을 넣어 증명한다(단일 칸이면 ‘찬우’ 칸이 없어 실패). 상대 몫(예빈) 칸은
  // 터치에서 같은 시트의 토글이라 따로 못 채우므로 0원으로 두고, 총액(=내 몫)만 확인한다
  await page.getByText('같이', { exact: true }).click();
  await fillAmount(page, '찬우', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  expect(await names(page, '지출')).toContain('관리비');
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '관리비')?.amount).toBe(100_000);
});

test('지출 줄 지우기는 상세 화면 → 초안 → 저장, W-10에는 ⋯ 없음', async ({
  page,
}) => {
  const { db, go } = await open(page);
  await go();
  // 2026-12-04: 지우기는 시트가 아니라 상세 화면 맨 아래.
  // 2026-12-17 사용자 결정 “항목 지우기 했을 때 컨펌창 떠야 함”: 초안에서 빼는 것도 묻는다
  await page.getByRole('button', { name: '공과금 880,000원' }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await page.getByRole('button', { name: /항목 지우기$/ }).click();
  await page
    .getByRole('alertdialog', { name: /지울까요\?$/ })
    .getByRole('button', { name: '지울게요' })
    .click();

  expect(await names(page, '지출')).toEqual(['식비', '용돈']);
  expect(lineOf(db, 'fixed')).toBeDefined();
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await planSaveNow(page);
  expect(lineOf(db, 'fixed')).toBeUndefined();
  expect(waitLine(db, 'fixed')).toBeUndefined();
  // 저축·투자 줄이 있으니 그래프는 그대로(2026-12-04 그래프 규칙)
  await expect(page.locator('.hg-plansum__chart')).toBeVisible();
  // 2026-12-16 사용자 결정: W-10 머리 ⋯(그만 모으기 등)는 없애고 그 자리에 ‘확인’(고친 게 없으면 비활성)
  await page.goto('/salary/items/goal-e');
  await expect(page.getByRole('button', { name: '더보기' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '확인', exact: true })).toBeDisabled();
});

test('저축·투자 항목을 지우면 열었던 템플릿에 남음', async ({ page }) => {
  const { db, go } = await open(page, '/salary/plan/split-draft');
  const current = db.splits[0];
  if (!current) throw new Error('seed');
  db.splits.push({
    ...current,
    id: 'split-draft',
    name: '검토할 템플릿',
    is_active: false,
    split_line: current.split_line
      .filter((line) => line.goal_id === 'goal-h')
      .map((line) => ({ ...line, id: 'draft-saving', split_id: 'split-draft' })),
  });
  await go();
  const saving = page.getByRole('region', { name: '저축·투자', exact: true });
  await saving.getByRole('button', { name: /^내 집 마련/ }).click();
  await page.getByRole('button', { name: '상세 보기' }).click();
  await page.getByRole('button', { name: /항목 지우기$/ }).click();
  await page
    .getByRole('alertdialog', { name: '내 집 마련을 지울까요?' })
    .getByRole('button', { name: '지울게요' })
    .click();
  await expect(page).toHaveURL(/\/salary\/plan\/split-draft$/);
  await expect(saving.getByRole('button', { name: /^내 집 마련/ })).toHaveCount(0);
});

test('순서 바꾸기(2026-11-26, 예전 편집 모드): 키보드 위·아래로 순서 → ‘완료’ 뒤 ‘저장하기’에서 저장, 줄 지우기 버튼 없음', async ({
  page,
}) => {
  const { db, go } = await open(page);
  // 2026-11-27 묶음 안에서만 순서를 바꿈: 묶음 없는 줄(고정지출 + 직접 추가 관리비)끼리 바꿈
  const sp0 = db.splits[0];
  const fixed0 = sp0?.split_line.find((l) => l.kind === 'custom' && l.name === '공과금');
  if (sp0 && fixed0)
    sp0.split_line.push({
      ...fixed0,
      id: 'line-mgmt',
      kind: 'custom',
      name: '관리비',
      amount: 0,
      sort: 99,
    });
  await go();
  await planAction(page, '순서 바꾸기');
  await expect(page.getByRole('link', { name: '이번 달 수입 체크' })).toHaveCount(0);
  // 지우기는 줄 금액 시트 ‘항목 지우기’에서만
  await expect(page.locator('.hg-receipt__del')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '고정지출 지우기' })).toHaveCount(0);
  await axe(page);
  // 같은 묶음 안에서만 순서를 바꿈(2026-12-01 맨 위 고정 용돈 줄 없앰, ‘용돈’은 묶음 없는 직접 추가 줄)
  await expect(page.getByRole('button', { name: '용돈 위로' })).toHaveCount(0);
  const up = page.getByRole('button', { name: '관리비 위로' });
  await up.focus();
  await expect(up).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByText('관리비, 1번째')).toBeAttached();
  expect(await names(page, '지출')).toEqual(['관리비', '공과금', '식비', '용돈']);
  // 아직 저장 전
  expect(db.rpc.includes('save_template_lines')).toBe(false);
  // 2026-12-16 ‘템플릿 저장 로직’: ‘완료’는 순서 바꾸기 상태를 끌 뿐이고 저장은 머리 ‘저장하기’에서 한 번에
  await page.getByRole('button', { name: '완료' }).click();
  expect(db.rpc.includes('save_template_lines')).toBe(false);
  expect(await names(page, '지출')).toEqual(['관리비', '공과금', '식비', '용돈']);
  await planSaveNow(page);
  expect(db.rpc.filter((x) => x === 'save_template_lines')).toHaveLength(1);
  expect(
    [...(db.splits[0]?.split_line ?? [])]
      .sort((a, b) => Number(a.sort) - Number(b.sort))
      .map((l) => l.kind),
  ).toEqual(['saving', 'saving', 'custom', 'custom', 'custom', 'custom']);
  // 이번 달 체크리스트도 같은 순서(묶음 차례 = 첫 줄이 나온 차례: 주거 관리비·공과금 → 생활비 식비 → 용돈)
  await page.goto('/salary'); // 2026-11-19 W-01 머리 링크 없앰
  await expect(page.locator('.hg-transfer__label').nth(2)).toHaveText('공과금');
  await page.goto('/salary/plan/current');
  await planAction(page, '순서 바꾸기');
  await page.getByRole('button', { name: '완료' }).click();
  expect(await planItems(page)).toContain('순서 바꾸기');
});

// 2026-12-16 사용자 결정 “주거 생활비 등 대분류끼리도 순서 바꿀 수 있으면 좋을 듯”
// 2026-12-16 사용자 결정 “공과금은 이 줄 빼기로 나오지 왜?? 상세보기로 통일하는게 맞지 않아?”
test('아직 저장하지 않은 줄도 시트에서 ‘상세 보기’(줄 상세가 초안 값으로 그림)', async ({ page }) => {
  const { db, go } = await open(page);
  Object.assign(db.me, { monthly_income: 5_000_000 });
  await go();
  // 초안에 새 지출 줄을 하나 더한다(아직 서버에 없음)
  await addSpend(page);
  await pickName(page, '세차');
  await fillAmount(page, '매달 얼마씩?', 30000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(page.getByRole('button', { name: '세차 30,000원' })).toBeVisible();
  expect(lineOf(db, 'custom', '세차')).toBeUndefined();
  // 시트에는 ‘이 줄 빼기’가 아니라 ‘상세 보기’ 하나
  await page.getByRole('button', { name: '세차 30,000원' }).click();
  await expect(page.getByRole('button', { name: '이 줄 빼기' })).toHaveCount(0);
  await page.getByRole('button', { name: '상세 보기' }).click();
  // 줄 상세가 초안 값으로 그려진다(서버에 줄이 없어도)
  await expect(page).toHaveURL(/\/salary\/lines\//);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('세차');
  // 맨 아래 ‘항목 지우기’는 확인창으로 묻고(2026-12-17) 초안에서만 뺀 뒤 W-01로 돌아온다
  await page.getByRole('button', { name: /항목 지우기$/ }).click();
  await page
    .getByRole('alertdialog', { name: /지울까요\?$/ })
    .getByRole('button', { name: '지울게요' })
    .click();

  await expect(page).toHaveURL(/\/salary\/plan/);
  await expect(page.getByRole('button', { name: '세차 30,000원' })).toHaveCount(0);
});

test('순서 바꾸기: 묶음(대분류)도 통째로 위아래로, 저장해야 반영', async ({ page }) => {
  const { db, go } = await open(page);
  await go();
  // 시드 묶음 차례는 주거(공과금) → 생활비(식비)
  const card = page.getByRole('region', { name: '지출', exact: true });
  await expect(card.locator('.hg-plancard__subhead')).toHaveText([
    '주거880,000원',
    '생활비880,000원',
  ]);
  await planAction(page, '순서 바꾸기');
  // 묶음 머리 소계 자리에 위·아래 버튼(묶음이 둘 이상일 때만)
  const up = page.getByRole('button', { name: '생활비 묶음 위로' });
  await expect(page.getByRole('button', { name: '주거 묶음 위로' })).toBeDisabled();
  await up.click();
  await expect(card.locator('.hg-plancard__subhead')).toHaveText(['생활비', '주거']);
  expect(await names(page, '지출')).toEqual(['식비', '공과금', '용돈']);
  // 아직 서버는 그대로
  expect(db.rpc.includes('save_template_lines')).toBe(false);
  await planAction(page, '완료');
  await planSaveNow(page);
  // 줄 차례가 통째로 바뀌어 저장됨(묶음 차례는 첫 줄이 나온 차례라 따로 저장할 열이 없다)
  expect(
    [...(db.splits[0]?.split_line ?? [])]
      .sort((a, b) => Number(a.sort) - Number(b.sort))
      .map((l) => l.name)
      .filter(Boolean),
  ).toEqual(['식비', '공과금', '용돈']);
});

test('합쳐서: 두 사람 Avatar 겹침, 입금 합, 월 수입날 둘, 지출 줄은 모두 지울 수 있음(2026-12-01 용돈 기본 줄 없음)', async ({
  page,
}) => {
  const { db, go } = await open(page);
  joinYebin(db);
  db.splits = [
    {
      id: 'split-j',
      owner_user_id: null,
      split_line: [
        ['saving', 'goal-h', null, 950_000, null],
        ['fixed', null, null, 1_560_000, null],
        ['custom', null, null, 350_000, '찬우 용돈'],
        ['custom', null, null, 270_000, '예빈 용돈'],
      ].map(([kind, goal_id, user_id, amount, name], i) => ({
        id: `j${i}`,
        split_id: 'split-j',
        kind,
        goal_id,
        user_id,
        name,
        amount,
        sort: i,
      })),
    },
  ];
  db.checklists = [];
  await go();
  const people = page.locator('.hg-plansum__people');
  const avatars = people.locator('.hg-avatars > .hg-avatar');
  await expect(avatars).toHaveCount(2);
  const [firstAvatar, secondAvatar] = await Promise.all([
    avatars.nth(0).boundingBox(),
    avatars.nth(1).boundingBox(),
  ]);
  if (!firstAvatar || !secondAvatar) throw new Error('월 수입 프로필 사진이 없어요');
  expect(secondAvatar.x).toBeLessThan(firstAvatar.x + firstAvatar.width);
  await expect(page.locator('.hg-plansum__amt')).toHaveText('6,200,000원');
  // 2026-12-17 사용자 결정 “밑줄 경로 없애고”: 사람 줄은 보여 주기만(고치기는 수입 기록에서)
  await expect(page.getByRole('button', { name: /월 수입 3,500,000원/ })).toHaveCount(0);
  const incomes = people.locator('.hg-plansum__person');
  await expect(incomes.nth(1)).toHaveText('예빈 2,700,000원');
  await expect(incomes.nth(0).locator('.hg-plansum__pamt')).toHaveCSS(
    'text-decoration-line',
    'none',
  );
  await expect(people.locator('.hg-ico')).toHaveCount(0);
  expect((await incomes.nth(0).boundingBox())?.y).toBe((await incomes.nth(1).boundingBox())?.y);
  expect(await names(page, '지출')).toEqual(['공과금', '찬우 용돈', '예빈 용돈']);
  // 용돈 기본 줄(사람마다 1줄, 지울 수 없음)은 2026-12-01 없앰: 이름이 ‘용돈’인 직접 추가 줄도 지울 수 있음
  // 2026-12-04: 지우기는 시트가 아니라 상세 화면(시트에는 ‘상세 보기’만)
  await page.getByRole('button', { name: /^공과금/ }).click();
  await expect(page.getByRole('button', { name: '상세 보기' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^찬우 용돈/ }).click();
  await expect(page.getByRole('dialog', { name: '찬우 용돈 금액' })).toBeVisible();
  await expect(page.getByRole('button', { name: '상세 보기' })).toBeVisible();
  await axe(page);
});

test('모자람: 도넛은 저축·투자·지출로 꽉, 여백 아래 줄은 점 없이 “월 수입 초과 320,000원”(금액만 danger) 한 번, 경고 문장 없음', async ({
  page,
}) => {
  const { db, go } = await open(page);
  Object.assign(lineOf(db, 'living') ?? {}, { amount: 1_200_000 });
  await go();
  // 139만 / 243만(기준 382만) → 36.39 / 63.61 → 36 / 64. 화면 읽기도 범례 줄과 같은 말(2026-12-29 A안, 예전 “미계획 −320,000원”)
  await expect(
    page.getByRole('img', { name: '저축·투자 36%, 지출 64%, 월 수입 초과 320,000원' }),
  ).toBeVisible();
  // 도넛은 저축·투자·지출로 꽉(미계획 조각 없음)
  await expect(page.locator('.hg-plansum__donut path')).toHaveCount(2);
  // 둘째 조각(지출 64%)은 36% 자리에서 시작해 큰 호(> 50%)로 그림
  await expect(page.locator('.hg-plansum__donut path').nth(1)).toHaveAttribute(
    'd',
    /A 13 13 0 1 1 /,
  );
  await expect(page.locator('.hg-plansum__legend .hg-plansum__lpct')).toHaveText(['36%', '64%']);
  await expect(page.locator('.hg-plansum__legend .hg-plansum__ltotal')).toHaveText([
    '1,390,000원',
    '2,430,000원',
    '320,000원',
  ]);
  // 2026-12-29 ‘W-01 요약 A안’: 넘친 줄은 여백 아래, 점 없이 “월 수입 초과” + 양수 금액(예전 “미계획 −320,000원”)
  const short = page.locator('.hg-plansum__legend li.is-short');
  await expect(short).toHaveText('월 수입 초과320,000원');
  await expect(short).toHaveClass(/hg-plansum__legend--free/);
  await expect(short.locator('.hg-plansum__dot')).toHaveCount(0);
  // 2026-12-29 ‘구분선이 없어진 만큼 간격 조정’: 선 없이 위 여백 8만
  await expect(short).toHaveCSS('border-top-width', '0px');
  await expect(short).toHaveCSS('margin-top', '8px');
  // 금액만 danger 토큰(라이트·다크 값이 달라 토큰으로 비교), 이름은 ink-2
  const colors = await short.evaluate((li) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--danger)';
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    return {
      danger,
      amt: getComputedStyle(li.querySelector('.hg-plansum__ltotal') as Element).color,
      name: getComputedStyle(li.querySelector('.hg-plansum__lname') as Element).color,
      save: getComputedStyle(
        document.querySelector('.hg-plansum__legend li .hg-plansum__ltotal') as Element,
      ).color,
    };
  });
  expect(colors.amt).toBe(colors.danger);
  expect(colors.name).not.toBe(colors.danger);
  expect(colors.save).not.toBe(colors.danger);
  // 2026-12-29: 같은 말을 두 번 하던 굵은 경고 문장 “계획이 월 수입보다 n 많아요”는 없음(공유 이미지 문장만 남음)
  await expect(page.locator('.hg-plansum__title')).toHaveCount(0);
  await expect(page.getByText('계획이 월 수입보다')).toHaveCount(0);
  await axe(page);
});

test('두 사람(2026-12-29 요약 A안): 미계획 줄 오른쪽에 사람별 두 줄(음수만 빨강), 합이 0원이어도 줄 있음, 합까지 넘치면 ‘월 수입 초과’ 전체 금액도', async ({
  page,
}) => {
  const { db, go } = await open(page);
  joinYebin(db); // 찬우 350만 + 예빈 270만 = 620만
  const meId = String(db.me.id);
  const row = (id: string, user_id: string, name: string | null, amount: number, i: number) => ({
    id,
    split_id: 'split-j',
    kind: name ? 'custom' : 'saving',
    goal_id: name ? null : 'goal-h',
    user_id,
    name,
    amount,
    sort: i,
  });
  // 찬우 몫 340만(남음 +10만), 예빈 몫 280만(넘침 −10만) → 합은 딱 620만(미계획 0원)
  db.splits = [
    {
      id: 'split-j',
      owner_user_id: null,
      split_line: [
        row('j0', meId, null, 1_000_000, 0),
        row('j1', meId, '월세', 2_400_000, 1),
        row('j2', 'yebin', '식비', 2_800_000, 2),
      ],
    },
  ];
  db.checklists = [];
  await go();
  const sum = page.locator('.hg-plansum');
  await expect(sum.locator('.hg-plansum__amt')).toHaveText('6,200,000원');
  // 사람 줄은 그대로 큰 금액 아래, 도넛은 큰 금액 오른쪽
  await expect(sum.locator('.hg-plansum__people')).toContainText('찬우 3,500,000원');
  await expect(sum.locator('.hg-plansum__sal .hg-plansum__donut')).toBeVisible();
  const legend = sum.locator('.hg-plansum__legend li');
  await expect(legend.locator('.hg-plansum__lpct')).toHaveText(['16%', '84%']);
  await expect(legend.nth(0).locator('.hg-plansum__ltotal')).toHaveText('1,000,000원');
  await expect(legend.nth(1).locator('.hg-plansum__ltotal')).toHaveText('5,200,000원');
  // 합이 0원이어도 사람별 값이 있으니 미계획 줄을 둔다: 합계 금액 없이 사람별 두 줄만
  const free = legend.nth(2);
  await expect(free).toHaveClass(/hg-plansum__legend--free/);
  await expect(free).not.toHaveClass(/is-short/);
  await expect(free.locator('.hg-plansum__dot')).toHaveCount(1);
  await expect(free.locator('.hg-plansum__lname')).toHaveText('미계획');
  await expect(free.locator('.hg-plansum__ltotal')).toHaveCount(0);
  const people = free.locator('.hg-plansum__lpeople > span');
  await expect(people).toHaveText(['찬우 100,000원', '예빈 −100,000원']);
  await expect(people.nth(1)).toHaveClass(/is-short/);
  // 세로 두 줄(둘째 줄이 아래), 오른쪽 끝 맞춤, 첫 줄은 ‘미계획’과 기준선
  const p0 = await people.nth(0).boundingBox();
  const p1 = await people.nth(1).boundingBox();
  const sb = await sum.boundingBox();
  const nameBox = await free.locator('.hg-plansum__lname').boundingBox();
  if (!p0 || !p1 || !sb || !nameBox) throw new Error('no box');
  expect(p1.y).toBeGreaterThanOrEqual(p0.y + p0.height);
  expect(Math.round(p1.x + p1.width)).toBe(Math.round(sb.x + sb.width));
  expect(Math.abs(p0.y + p0.height - (nameBox.y + nameBox.height))).toBeLessThanOrEqual(2);
  const colors = await free.evaluate((li) => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--danger)';
    document.body.append(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    const vals = [...li.querySelectorAll('.hg-plansum__perval')].map(
      (e) => getComputedStyle(e).color,
    );
    return { danger, vals };
  });
  expect(colors.vals[0]).not.toBe(colors.danger);
  expect(colors.vals[1]).toBe(colors.danger);
  // 사람별 금액은 15/700, 이름은 13 slate
  await expect(people.nth(0).locator('.hg-plansum__perval')).toHaveCSS('font-size', '15px');
  await expect(people.nth(0).locator('.hg-plansum__pername')).toHaveCSS('font-size', '13px');
  await axe(page);

  // 예빈 식비 330만 → 합 670만 > 620만: 전체 넘침 50만도 함께(점 없이 ‘월 수입 초과’ + 양수 빨강 첫 줄), 그 아래 사람별
  const food = db.splits[0]?.split_line.find((l) => l.id === 'j2');
  if (food) food.amount = 3_300_000;
  await page.reload();
  await expect(
    page.getByRole('img', { name: '저축·투자 15%, 지출 85%, 월 수입 초과 500,000원' }),
  ).toBeVisible();
  const over = sum.locator('.hg-plansum__legend li.is-short');
  await expect(over.locator('.hg-plansum__lname')).toHaveText('월 수입 초과');
  await expect(over.locator('.hg-plansum__dot')).toHaveCount(0);
  await expect(over.locator('.hg-plansum__ltotal')).toHaveText('500,000원');
  await expect(over.locator('.hg-plansum__lpeople > span')).toHaveText([
    '찬우 100,000원',
    '예빈 −600,000원',
  ]);
  const ob = await over.locator('.hg-plansum__ltotal').boundingBox();
  const op = await over.locator('.hg-plansum__lpeople > span').first().boundingBox();
  if (!ob || !op) throw new Error('no box');
  expect(op.y).toBeGreaterThanOrEqual(ob.y + ob.height);
  await expect(page.locator('.hg-plansum__title')).toHaveCount(0);
  await axe(page);
});

test('공유하기: 브라우저는 PNG 내려받기 + Toast', async ({ page }) => {
  const { go } = await open(page);
  await go();
  const dl = page.waitForEvent('download');
  await planAction(page, '공유하기');
  const file = await dl;
  expect(file.suggestedFilename()).toBe('sweetwo-plan-2026-10-07.png');
  await expect(page.getByText('이미지를 저장했어요')).toBeVisible();
});

test('금액 가리기: 영수증 금액은 •••, 공유 이미지도 가린 금액으로', async ({ page }) => {
  const { go } = await open(page);
  await page.addInitScript(() => localStorage.setItem('sweetwo.masked', '1'));
  // 이미지에 그린 글자를 모음(가린 금액인지 확인)
  await page.addInitScript(() => {
    const w = window as unknown as { __drawn: string[] };
    w.__drawn = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t: string, x: number, y: number) {
      w.__drawn.push(t);
      return fill.call(this, t, x, y);
    };
  });
  await go();
  await expect(page.locator('.hg-plansum__amt')).toContainText('•••');
  await expect(page.locator('.hg-receipt__amt').first()).toHaveText('•••');
  await expect(page.locator('.hg-plansum__title')).toHaveCount(0); // 2026-12-16 문장 없앰
  const dl = page.waitForEvent('download');
  await planAction(page, '공유하기');
  await dl;
  const drawn = await page.evaluate(() => (window as unknown as { __drawn: string[] }).__drawn);
  expect(drawn).toContain('•••');
  expect(drawn.some((t) => /만 원/.test(t))).toBe(false);
  expect(drawn).toContain('내 집 마련');
});

test('W-10 ‘매달 금액 바꾸기’ 주소(?line=): 그 저금 줄 시트를 열고 시작, ‘저금 보기’', async ({
  page,
}) => {
  const { go } = await open(page, '/salary/plan?line=goal-h');
  await go();
  const sheet = page.getByRole('dialog', { name: '내 집 마련 금액' });
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  await sheet.getByRole('button', { name: '상세 보기' }).click();
  await expect(page).toHaveURL(/\/salary\/items\/goal-h$/);
});

test('오프라인: 줄을 눌러도 시트 없이 “인터넷에 연결되면 할 수 있어요”', async ({ page }) => {
  const { go } = await open(page);
  await go();
  expect(await planItems(page)).toContain('순서 바꾸기');
  await goOffline(page);
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  await expect(page.getByText('인터넷에 연결되면 할 수 있어요')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await goOnline(page);
});

// ── QA 5구간(2026-11-12) ────────────────────────────────────────────

test('Toast에 ‘되돌리기’가 없음(2026-12-04, 예전 S5-03)', async ({ page }) => {
  const { db, go } = await open(page);
  await go();
  await page.getByRole('button', { name: '식비 880,000원' }).click();
  const sheet = page.getByRole('dialog', { name: '식비 금액' });
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('800000');
  await sheet.getByRole('button', { name: '확인' }).click();
  // 2026-12-16 ‘템플릿 저장 로직’: 줄마다 Toast를 띄우지 않고(화면이 눈에 보이게 바뀜) 저장할 때 하나만
  await expect(page.locator('.hg-toast')).toHaveCount(0);
  await planSaveNow(page);
  await expect(page.getByRole('button', { name: '되돌리기' })).toHaveCount(0);
  await expect.poll(() => lineOf(db, 'living')?.amount).toBe(800_000);
});

test('못 불러오면 오류 카드 + 다시 시도, 구간 탭은 그대로(S5-02)', async ({ page }) => {
  const { go } = await open(page);
  let fail = true;
  await page.route('**/rest/v1/salary_split*', (r) =>
    fail
      ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' })
      : r.fallback(),
  );
  await go();
  await expect(page.getByText('잠시 문제가 생겼어요')).toBeVisible({ timeout: 20_000 });
  // 오류 화면 머리는 구간 이름(템플릿 이름을 아직 모름, 2026-12-03)
  await expect(page.getByRole('heading', { name: '월 수입 계획 템플릿', level: 1 })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.locator('.hg-plansum')).toBeVisible();
});

test('오프라인: ‘+ 저금 추가’도 W-11로 가지 않음(S5-08)', async ({ page }) => {
  const { go } = await open(page);
  await go();
  expect(await planItems(page)).toContain('순서 바꾸기');
  await goOffline(page);
  await page.getByRole('button', { name: '+ 저축·투자 추가' }).click();
  await expect(page.getByText('인터넷에 연결되면 할 수 있어요')).toBeVisible();
  await expect(page).toHaveURL(/\/salary\/plan\/[^/?#]+$/);
  await goOnline(page);
});

test('금액 가리기: 화면 읽기는 “가려진 금액”, 월 수입 넘김 안내도 가림(S5-12)', async ({ page }) => {
  const { go } = await open(page);
  await page.addInitScript(() => localStorage.setItem('sweetwo.masked', '1'));
  await go();
  await page.getByRole('button', { name: '식비 가려진 금액' }).click();
  const sheet = page.getByRole('dialog', { name: '식비 금액' });
  // 2026-12-04: “미계획 금액 n원” 줄은 없앴고, 월급을 넘을 때 안내의 금액만 가림
  await sheet.getByRole('textbox', { name: '식비 금액' }).fill('5000000');
  await expect(sheet.locator('.hg-help', { hasText: '월 수입보다' })).toContainText('가려진 금액');
});

test('W-02 ‘이번 달’도 못 불러오면 오류 카드(‘월 수입 없음’ 카드가 아님, S5-02)', async ({ page }) => {
  const { go } = await open(page, '/salary');
  const fail = (r: Route) =>
    r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' });
  await page.route('**/rest/v1/pay_checklist*', fail);
  await page.route('**/rest/v1/rpc/ensure*', fail);
  await go();
  await expect(page.getByText('잠시 문제가 생겼어요')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  await expect(page.getByText('월 수입을 넣으면 월 수입 계획을 만들어 드려요')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '이번 달 수입 체크', level: 1 })).toBeVisible();
});

/** 첫 달: 지출 줄(고정지출·생활비·직접 추가)이 없는 월급 계획 */
function noSpend(db: MemDb) {
  const sp = db.splits[0];
  if (sp)
    sp.split_line = sp.split_line.filter(
      (l) => !['fixed', 'living', 'custom'].includes(String(l.kind)), // 시드 ‘용돈’도 직접 추가 줄(2026-12-01)
    );
}

test('빈 지출 카드(2026-11-27 A안): 칩 없이 ‘+ 지출 추가’ 한 줄 → W-01e 칩(자주 쓰는 것 + 더 보기) → 지출 줄', async ({
  page,
}) => {
  const { db, go } = await open(page);
  noSpend(db);
  await go();
  const card = page.getByRole('region', { name: '지출', exact: true });
  // W-01 화면에는 칩이 없음(추가 줄 하나)
  await expect(card.locator('.hg-chip')).toHaveCount(0);
  await expect(card.getByRole('button', { name: '+ 지출 추가' })).toBeVisible();
  // 맨 위 칩 카드와 ‘다 넣었어요’ ‘건너뛸게요’는 없음
  await expect(page.getByRole('region', { name: '매달 나가는 지출이 있어요?' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '다 넣었어요' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '건너뛸게요' })).toHaveCount(0);
  // W-01e 1단계(2026-12-02 ‘주제 탭 + 그림 칩’): ‘자주 쓰는 것’ 탭 칩 + 칩 줄 맨 끝 ‘+ 직접 정하기’(2026-12-28)
  await addSpend(page);
  const chips = page.getByRole('group', { name: '지출 이름' });
  const topics = page.getByRole('tablist', { name: '주제' });
  await expect(topics.getByRole('tab')).toHaveText([
    '자주 쓰는 것',
    '생활비',
    '주거',
    '교통',
    '가족',
    '금융',
  ]);
  for (const n of ['식비', '월세', '관리비', '공과금', '휴대폰 요금', '보험료'])
    await expect(chips.getByRole('button', { name: n, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '직접 정하기' })).toBeVisible();
  // 다른 주제 칩은 그 탭에서만
  await expect(chips.getByRole('button', { name: '반려동물', exact: true })).toHaveCount(0);
  await topics.getByRole('tab', { name: '가족' }).click();
  await expect(chips.getByRole('button')).toHaveText([
    '부모님 용돈',
    '자녀 교육비',
    '육아용품',
    '반려동물',
    '경조사비',
    '학원비',
    '돌봄',
    '산후조리',
    // 2026-12-28 사용자 결정: 칩 줄 맨 끝 ‘+ 직접 정하기’(그림 없음)
    '+ 직접 정하기',
  ]);
  // ‘자주 쓰는 것’에 올라온 칩도 제 주제 탭에 그대로(2026-12-02 사용자 결정)
  await topics.getByRole('tab', { name: '주거' }).click();
  await expect(chips.getByRole('button', { name: '월세', exact: true })).toBeVisible();
  await axe(page);
  // 가짜 추천 금액 없음: 칩만, 금액은 직접
  await chips.getByRole('button', { name: '월세', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 500000);
  await page.getByRole('button', { name: '추가하기' }).click();
  // 2026-12-16 ‘템플릿 저장 로직’: 초안에만 들어가고 서버는 ‘저장하기’에서
  await expect(page.getByRole('button', { name: '월세 500,000원' })).toBeVisible();
  expect(lineOf(db, 'custom', '월세')).toBeUndefined();
  // 이어서: 넣은 이름은 칩에서 숨김, 다른 주제 탭 칩도 고를 수 있음
  await addSpend(page);
  await expect(chips.getByRole('button', { name: '월세', exact: true })).toHaveCount(0);
  await topics.getByRole('tab', { name: '주거' }).click();
  await chips.getByRole('button', { name: '전세 대출 이자', exact: true }).click();
  await expect(formQuestion(page)).toHaveText(
    '전세 대출 이자 매달 얼마씩 쓸까요?',
  );
  await fillAmount(page, '매달 얼마씩?', 300000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect.poll(() => names(page, '지출')).toEqual(['월세', '전세 대출 이자']);
  // 저장하면 둘 다 서버에 들어가고, 새로 열어도 그대로
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '월세')?.amount).toBe(500_000);
  expect(lineOf(db, 'custom', '전세 대출 이자')?.amount).toBe(300_000);
  await page.reload();
  expect(await planItems(page)).toContain('순서 바꾸기');
});

test('지출 1단계: 주제에 남은 칩이 없으면 안내 한 줄(2026-12-17 사용자 결정)', async ({ page }) => {
  const { db, go } = await open(page);
  const sp = db.splits[0];
  // ‘자주 쓰는 것’ 칩 여섯을 모두 쓰고 있는 상태로 둔다
  if (sp)
    sp.split_line = ['식비', '월세', '관리비', '공과금', '휴대폰 요금', '보험료'].map(
      (name, i) => ({
        id: `line-top-${i}`,
        split_id: sp.id,
        kind: 'custom',
        goal_id: null,
        user_id: null,
        name,
        amount: 10_000,
        sort: i,
        category: null,
      }),
    );
  await go();
  await addSpend(page);
  const chips = page.getByRole('group', { name: '지출 이름' });
  const topics = page.getByRole('tablist', { name: '주제' });
  // 2026-12-28: 주제에 남은 칩이 없어도 맨 끝 ‘+ 직접 정하기’ 칩은 그대로 있다
  await expect(chips.getByRole('button')).toHaveText(['+ 직접 정하기']);
  await expect(page.getByText('자주 쓰는 것 항목이 모두 추가되었어요.')).toBeVisible();
  await expect(page.getByRole('button', { name: '직접 정하기' })).toBeVisible();
  await axe(page);
  // 다른 주제로 넘기면 칩이 다시 보이고 안내는 사라짐
  await topics.getByRole('tab', { name: '가족' }).click();
  await expect(chips.getByRole('button', { name: '반려동물', exact: true })).toBeVisible();
  await expect(page.getByText('항목이 모두 추가되었어요.', { exact: false })).toHaveCount(0);
});

test('빈 지출 카드: ‘+ 지출 추가’ → “직접 정하기” → 이름 칸', async ({ page }) => {
  const { db, go } = await open(page);
  noSpend(db);
  await go();
  await addSpend(page);
  await page.getByRole('button', { name: '직접 정하기' }).click();
  await expect(page.getByRole('textbox', { name: '항목 이름' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '항목 이름' })).toHaveValue('');
});

test('지출 줄이 있으면 빈 지출 카드 없음, ‘+ 지출 추가’는 선택 시트 없이 바로 W-01e', async ({
  page,
}) => {
  const { go } = await open(page);
  await go();
  expect(await planItems(page)).toContain('순서 바꾸기');
  await expect(page.locator('.hg-plancard .hg-chip')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ 같이 쓰는 통장 추가' })).toHaveCount(0);
  await page.getByRole('button', { name: '+ 지출 추가' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '지출 추가', level: 1 })).toBeVisible();
});

test('빈 상태(저축·투자도 지출도 0줄): ⋯ 비었다가 줄이 생기면 ‘공유하기’, 둘이 되면 ‘순서 바꾸기’도', async ({
  page,
}) => {
  const { db, go } = await open(page);
  const sp = db.splits[0];
  if (sp) sp.split_line = [];
  await go();
  // 2026-11-27 A안: 빈 묶음은 칩 없이 추가 줄 둘
  await expect(page.locator('.hg-plancard .hg-chip')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ 저축·투자 추가' })).toBeVisible();
  // 줄이 없으면 머리 ⋯ 자체가 비어 있음
  for (const n of ['순서 바꾸기', '공유하기'])
    expect(await planItems(page)).not.toContain(n);
  await axe(page);
  // 줄 하나(‘+ 지출 추가’ → 칩 → 금액)가 생기면 ‘공유하기’만
  // (2026-12-03 사용자 결정: 순서를 바꿀 줄이 둘 이상일 때만 ‘순서 바꾸기’)
  await addSpend(page);
  await page
    .getByRole('group', { name: '지출 이름' })
    .getByRole('button', { name: '월세', exact: true })
    .click();
  await fillAmount(page, '매달 얼마씩?', 500000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(
    page.getByRole('region', { name: '지출', exact: true }).getByText('월세'),
  ).toBeVisible();
  expect(await planItems(page)).toEqual(['공유하기']);
  // 다른 묶음 줄이 하나 더 생겨도 아직 없음(월세 = 주거, 식비 = 생활비라 각 묶음 안에서 옮길 곳이 없음)
  await addSpend(page);
  await page
    .getByRole('group', { name: '지출 이름' })
    .getByRole('button', { name: '식비', exact: true })
    .click();
  await fillAmount(page, '매달 얼마씩?', 300000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(
    page.getByRole('region', { name: '지출', exact: true }).getByText('식비'),
  ).toBeVisible();
  expect(await planItems(page)).toEqual(['공유하기']);
  // 같은 묶음(주거)에 줄이 둘이 되면 ‘순서 바꾸기’도
  await addSpend(page);
  await page
    .getByRole('group', { name: '지출 이름' })
    .getByRole('button', { name: '공과금', exact: true })
    .click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect(
    page.getByRole('region', { name: '지출', exact: true }).getByText('공과금'),
  ).toBeVisible();
  expect(await planItems(page)).toEqual(expect.arrayContaining(['순서 바꾸기', '공유하기']));
});

test('0원보다 큰 저축·투자나 지출 줄이 하나라도 있으면 도넛', async ({ page }) => {
  const { db, go } = await open(page);
  Object.assign(db.me, { monthly_income: 4_000_000 });
  const template = db.splits[0];
  const spend = template?.split_line.find((line) => line.name === '용돈');
  const saving = template?.split_line.find((line) => line.goal_id === 'goal-h');
  if (!template || !spend || !saving) throw new Error('seed');

  template.split_line = [{ ...spend, amount: 400_000 }];
  await go();
  const sum = page.locator('.hg-plansum');
  const donut = sum.locator('.hg-plansum__donut');
  await expect(donut.locator('.hg-plansum__slice--spend')).toBeVisible();
  await expect(sum.locator('.hg-plansum__table')).toHaveCount(0);
  await axe(page);

  template.split_line = [{ ...spend, amount: 0 }, { ...saving, amount: 0 }];
  await page.reload();
  await expect(donut).toHaveCount(0);
  await expect(sum.locator('.hg-plansum__table li')).toHaveText(['미계획4,000,000원']);
  await expect(sum.locator('.hg-preview')).toHaveCount(0);

  Object.assign(db.me, { monthly_income: 0 });
  template.split_line = [{ ...saving, amount: 100_000 }];
  await page.reload();
  await expect(donut.locator('.hg-plansum__slice--saving')).toBeVisible();
  await expect(sum.locator('.hg-plansum__table')).toHaveCount(0);
});

test('저축·투자 0원 + 0원인 지출 줄만: 미계획 한 줄만(0원인 지출 줄은 표에 없음, 2026-12-02 행동 줄 없앰)', async ({
  page,
}) => {
  const { db, go } = await open(page);
  db.goals.length = 0;
  const sp0 = db.splits[0];
  if (sp0) sp0.split_line = sp0.split_line.filter((l) => isKind(l, 'fixed')).map((l) => ({ ...l, amount: 0 }));
  await go();
  const sum = page.locator('.hg-plansum');
  await expect(sum.locator('.hg-plansum__start')).toHaveCount(0);
  // 미계획 = 월급 전부라 표에 미계획 한 줄
  await expect(sum.locator('.hg-plansum__table li')).toHaveText(['미계획3,500,000원']);
});

test('월 수입 0원이어도 줄이 0개면 아래 버튼 숨김', async ({ page }) => {
  const { db, go } = await open(page);
  Object.assign(db.me, { monthly_income: 0 });
  const sp = db.splits[0];
  if (sp) sp.split_line = [];
  await go();
  await expect(page.getByRole('button', { name: '월 수입 입력하기' })).toBeVisible();
  // 줄이 없으면 머리 ⋯에 편집·공유하기·추천값 없음(수입 기록 등은 그대로)
  for (const n of ['순서 바꾸기', '공유하기'])
    expect(await planItems(page)).not.toContain(n);
});

test('공유 이미지: 저축·투자 줄 보조 줄이 화면과 같은 글(메모), 요약 범례', async ({ page }) => {
  const { db, go } = await open(page);
  // 2026-12-17 사용자 결정(모은 금액 없애기): 저축·투자 줄 보조 줄은 메모뿐
  const g = db.goals.find((x) => x.id === 'goal-h');
  if (g) g.memo = '청약 통장';
  await page.addInitScript(() => {
    const w = window as unknown as { __drawn: string[] };
    w.__drawn = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t: string, x: number, y: number) {
      w.__drawn.push(t);
      return fill.call(this, t, x, y);
    };
  });
  await go();
  const note = '청약 통장';
  await expect(page.getByText(note)).toBeVisible();
  const dl = page.waitForEvent('download');
  await planAction(page, '공유하기');
  await dl;
  const drawn = await page.evaluate(() => (window as unknown as { __drawn: string[] }).__drawn);
  expect(drawn).toContain(note);
  // 2026-11-26 요약은 화면과 같은 세로 목록 범례: 이름 + 오른쪽 값(퍼센트, 미계획은 금액), 범례 금액 열은 없음
  expect(drawn).toEqual(expect.arrayContaining(['저축·투자', '40%', '지출', '60%']));
  expect(drawn).not.toContain('미계획'); // 2026-11-26: 미계획 0원이면 줄 없음
  expect(drawn.filter((t) => t === '1,390,000원')).toHaveLength(1); // 묶음 머리 합계만(범례 금액 없음)
});

test('지출 묶음(2026-11-27 ‘대분류 안 소분류’): 묶음 소제목 + 소계, 생활비 줄(2026-11-28 직접 추가 줄)도 생활비 묶음, 묶음 없는 줄은 맨 아래, 칩으로 넣으면 그 묶음', async ({
  page,
}) => {
  const { db, go } = await open(page);
  Object.assign(db.me, { monthly_income: 6_000_000 });
  const sp0 = db.splits[0];
  const fixed0 = sp0?.split_line.find((l) => l.kind === 'custom' && l.name === '공과금');
  if (sp0 && fixed0) {
    const add = (id: string, name: string, amount: number, category: string | null) =>
      sp0.split_line.push({
        ...fixed0,
        id,
        kind: 'custom',
        name,
        amount,
        category,
        sort: 90 + sp0.split_line.length,
      });
    add('l-goods', '생활용품', 600_000, 'living');
    add('l-rent', '월세', 700_000, 'housing');
    add('l-gym', '헬스장', 50_000, null);
  }
  await go();
  const card = page.getByRole('region', { name: '지출', exact: true });
  // 2026-12-16 ‘대분류끼리도 순서 바꾸기’: 묶음 차례는 그 묶음 첫 줄이 나온 차례(시드 공과금(주거)이 먼저)
  await expect(card.locator('.hg-plancard__subhead')).toHaveText([
    '주거1,580,000원',
    '생활비1,480,000원',
  ]);
  await expect(card.locator('.hg-plancard__subhead').first()).toHaveCSS('font-size', '13px');
  expect(await names(page, '지출')).toEqual([
    '공과금',
    '월세',
    '식비',
    '생활용품',
    '용돈',
    '헬스장',
  ]);
  await expect(card.getByRole('list', { name: '생활비', exact: true })).toBeVisible();
  await axe(page);
  // 칩(생활비 묶음 ‘의류’)으로 넣으면 그 묶음, 글자로 넣으면 묶음 없음
  await addSpend(page);
  const chips = page.getByRole('group', { name: '지출 이름' });
  await page.getByRole('tablist', { name: '주제' }).getByRole('tab', { name: '생활비' }).click();
  await chips.getByRole('button', { name: '의류', exact: true }).click();
  await fillAmount(page, '매달 얼마씩?', 100000);
  await page.getByRole('button', { name: '추가하기' }).click();
  // 2026-12-16 ‘템플릿 저장 로직’: 초안에 담겨 화면에는 바로 그 묶음에 보이고, 서버는 ‘저장하기’에서
  await expect(
    card.getByRole('list', { name: '생활비', exact: true }).getByText('의류'),
  ).toBeVisible();
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '의류')?.category).toBe('living');
  await addSpend(page);
  // 2026-12-28: ‘+ 직접 정하기’는 칩 줄 맨 끝 칩 → 이름 시트 → ‘다음’
  await pickName(page, '세차');
  await fillAmount(page, '매달 얼마씩?', 10000); // 2026-12-07 사용자 결정: 0원 줄은 만들 수 없음
  await page.getByRole('button', { name: '추가하기' }).click();
  await expect
    .poll(() => names(page, '지출'))
    .toEqual(['공과금', '월세', '식비', '생활용품', '의류', '용돈', '헬스장', '세차']);
  await planSaveNow(page);
  expect(lineOf(db, 'custom', '세차')?.category ?? null).toBeNull();
});
