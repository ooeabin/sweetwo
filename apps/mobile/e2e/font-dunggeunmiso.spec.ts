import { test, expect } from '@playwright/test';
import { axe } from './axe';
import { emptyV22, mockOnboarding, seed } from './mocks';

// 2026-11-30 사용자 결정 ‘글꼴 둥근미소’ + ‘글꼴 하나일 때 위계’(DESIGN.md ‘글꼴’, ‘강약 기준’ 8번).
// 사용자 앱 글꼴은 학교안심 둥근미소 Regular 하나: 굵기 토큰(700)은 역할 값으로 남고 보이는 글꼴은 둥근미소, 가짜 굵게 없음.
// 설명·도움말 문장은 13/20 stone(이름표 13 slate보다 한 단계 연하게).
const NOW = new Date('2026-10-07T10:00:00+09:00');

test('보이는 글꼴은 둥근미소 Regular 하나(700 자리도), 가짜 굵게 없음, 설명 문장은 13/20 stone', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  const db = await mockOnboarding(page, { now: NOW });
  seed(db);
  db.v22 = emptyV22();
  await page.goto('/settings');
  const help = page.locator('.hg-help', { hasText: '금액을 가려요' });
  await expect(help).toBeVisible();
  const r = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].filter(
      (f) => f.family.replace(/"/g, '') === 'Hakgyoansim Dunggeunmiso',
    );
    const root = document.querySelector('.hg-root[data-platform]') as HTMLElement;
    const bold = [...document.querySelectorAll<HTMLElement>('.hg-root *')].find(
      (e) => getComputedStyle(e).fontWeight === '700' && (e.textContent ?? '').trim() !== '',
    );
    const help = [...document.querySelectorAll<HTMLElement>('.hg-help')].find((e) =>
      e.textContent?.includes('금액을 가려요'),
    );
    if (!help) throw new Error('도움말이 없어요');
    const probe = document.createElement('span');
    probe.style.color = 'var(--stone)';
    root.appendChild(probe);
    const stone = getComputedStyle(probe).color;
    probe.style.color = 'var(--slate)';
    const slate = getComputedStyle(probe).color;
    probe.remove();
    const hs = getComputedStyle(help);
    return {
      faces: faces.map((f) => `${f.weight}:${f.status}`),
      rootFamily: getComputedStyle(root).fontFamily,
      synthesis: getComputedStyle(root).fontSynthesisWeight,
      boldFamily: bold ? getComputedStyle(bold).fontFamily : '',
      boldSynthesis: bold ? getComputedStyle(bold).fontSynthesisWeight : '',
      help: `${hs.fontSize}/${hs.lineHeight}/${hs.fontWeight}`,
      helpIsStone: hs.color === stone,
      stoneIsNotSlate: stone !== slate,
    };
  });
  // 글꼴 파일 하나가 굵기 100~900을 덮음(Bold 파일 없음), 실제로 받아짐
  expect(r.faces).toEqual(['100 900:loaded']);
  expect(r.rootFamily.startsWith('"Hakgyoansim Dunggeunmiso"')).toBe(true);
  expect(r.synthesis).toBe('none');
  // 700 토큰 자리(상자·묶음 제목, 금액)도 같은 글꼴, 가짜 굵게 없음
  expect(r.boldFamily.startsWith('"Hakgyoansim Dunggeunmiso"')).toBe(true);
  expect(r.boldSynthesis).toBe('none');
  expect(r.help).toBe('13px/20px/400');
  expect(r.helpIsStone).toBe(true);
  expect(r.stoneIsNotSlate).toBe(true);
  const a = await axe(page);
  expect(a.violations.map((v) => v.id)).toEqual([]);
});
