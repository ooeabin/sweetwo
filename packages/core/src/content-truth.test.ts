import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseConsentDoc } from './consent-doc';
import { CONSENT_VERSIONS } from './schemas/auth';

// 2026-12-30 UX 검수: 사용자에게 보이는 글(FAQ, 가입 동의 문서, 약관, 가이드·체크리스트)이 없앤 기능을 약속하지 않는지,
// 동의 기록 버전(CONSENT_VERSIONS)이 앱·사이트가 보여 주는 문서 판과 같은지 확인한다.
// 정본: 08 7·8장(연결 해제·다시 연결·계정 삭제), 23 F-04 ‘파트너에게 숨기기’, 36 FAQ.

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const read = (p: string) => readFileSync(root(p), 'utf8');
const noComments = (md: string) => md.replace(/<!--[\s\S]*?-->/g, '');
const front = (md: string, key: string) =>
  new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(noComments(md).split(/\n---\n/)[0] ?? '')?.[1]?.trim();

const SITE = 'apps/site/src/content';
const APP = 'packages/app/src/content';

/** 사용자에게 보이는 지금 글(보관본·옛 약관 판은 빼고) */
const LIVE = [
  `${SITE}/faq.md`,
  `${SITE}/consents/space-sharing.md`,
  `${SITE}/consents/privacy.md`,
  `${SITE}/consents/marketing.md`,
  `${SITE}/terms/draft-v3.md`,
  `${APP}/checklist.md`,
  `${APP}/guides.md`,
];

/** 없앤 기능·옛 말(같은 뜻을 바꿔 쓴 것도 잡도록 짧게) */
const GONE: [RegExp, string][] = [
  [/다시 연결하면 되살/, '30일 재연결 복구(08 8장: 미룸, 다시 연결은 복구 없는 새 요청)'],
  [/총액만|금액만 보여|합계만/, '자산 공개 범위 ‘총액만’(2026-12-22 없앰)'],
  [/공개 범위/, '공개 범위 고르기·설정 › 공개 범위(2026-12-22·30 없앰)'],
  [/저축·투자만 보여|했어요만 보여/, '월급 계획 공개 단계(ADR 0011 없앰)'],
  [/합쳐서 쓰자|‘좋아요’를 눌러/, '합치기 제안·승인(ADR 0011 없앰)'],
  [/원금으로 보기/, '‘원금으로 보기’(2026-11-30 없앰)'],
  [/냈어요’로 모은 금액|모은 금액에서 뺄/, '사용할 곳 메모 잔금 빼기(2026-12-17·30 없앰)'],
  [/고친 사람은 바로 되돌릴/, 'Toast 되돌리기(2026-12-04 없앰)'],
  [/모은 내역/, '모은 내역(2026-12-17 모은 금액 없앰)'],
];

describe('사용자 글에 없앤 기능이 없음', () => {
  for (const file of LIVE)
    it(file, () => {
      const body = noComments(read(file));
      for (const [re, why] of GONE) expect(body, `${file}: ${why}`).not.toMatch(re);
    });

  it('FAQ: 한 사람만으로는 시작하지 않음(ADR 0013), 광고는 순위와 결산표 두 곳', () => {
    const faq = noComments(read(`${SITE}/faq.md`));
    const answer = (n: number) =>
      new RegExp(`### ${n}\\. [^\\n]+\\n+([^#]+)`).exec(faq)?.[1]?.trim() ?? '';
    expect(answer(5)).toMatch(/^아니요/);
    expect(answer(21)).toMatch(/자산 순위/);
    expect(answer(21)).toMatch(/결산표/);
    expect(answer(7)).toMatch(/파트너에게 숨기기/);
    expect(answer(7)).toMatch(/공동 명의는 숨길 수 없어요/);
    expect(answer(20)).toMatch(/휴지통에 들어가지 않아/);
  });
});

describe('동의 문서와 약관 판', () => {
  it('공간 공유 동의 v2: 해제 뒤 남는 것·지우는 것, 되살리기 없음, 계정 삭제 취소와 휴지통 기한을 나눔', () => {
    const d = parseConsentDoc(read(`${SITE}/consents/space-sharing.md`));
    expect(d.version).toBe(CONSENT_VERSIONS.space_sharing);
    const text = d.blocks.map((b) => (b.kind === 'ul' ? b.items.join(' ') : b.text)).join(' ');
    expect(text).toMatch(/각자에게 남는 것/);
    expect(text).toMatch(/지워진 것은 되살릴 수 없어요/);
    expect(text).toMatch(/새로 연결 요청/);
    expect(text).toMatch(/30일 안에 다시 로그인하면 삭제를 취소/);
    expect(text).toMatch(/휴지통의 30일은 이와 따로/);
    expect(text).toMatch(/파트너에게 숨기기/);
  });

  it('공간 공유 v1 원문은 보관본으로 남음(이미 v1로 남은 동의 기록이 가리키는 글)', () => {
    const v1 = parseConsentDoc(read(`${SITE}/consents/archive/space-sharing-v1.md`));
    expect(v1.version).toBe('v1');
    expect(v1.blocks.some((b) => b.kind === 'p' && b.text.includes('30일 안에 두 사람이'))).toBe(
      true,
    );
  });

  it('앱 복사본은 원본과 같음(pnpm content:sync)', () => {
    for (const name of ['faq.md', 'consents/space-sharing.md', 'consents/privacy.md'])
      expect(read(`${APP}/${name}`).replace(/^<!--[^\n]*-->\n/, ''), name).toBe(
        read(`${SITE}/${name}`),
      );
  });

  it('마케팅·개인정보 동의 문서 판은 그대로', () => {
    expect(front(read(`${SITE}/consents/marketing.md`), 'version')).toBe(
      CONSENT_VERSIONS.marketing,
    );
  });

  // 시행일이 있는 판만 웹사이트 L-05에 보인다(Policy.astro). 앱은 L-05를 보여 주고 이 버전으로 동의를 기록하므로
  // CONSENT_VERSIONS는 ‘시행일이 있는 가장 새 판’이어야 한다(보여 주지 않은 판에 동의했다고 기록하지 않음).
  const dated = (dir: string) =>
    readdirSync(root(`${SITE}/${dir}`))
      .filter((f) => f.endsWith('.md'))
      .map((f) => {
        const md = read(`${SITE}/${dir}/${f}`);
        return { f, version: front(md, 'version'), effective: front(md, 'effective') ?? '' };
      })
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.effective))
      .sort((a, b) => b.effective.localeCompare(a.effective));

  it('약관·처리방침: CONSENT_VERSIONS = 시행일이 있는 가장 새 판, 옛 판 파일은 그대로 남음', () => {
    expect(dated('terms')[0]?.version).toBe(CONSENT_VERSIONS.terms);
    expect(dated('privacy')[0]?.version).toBe(CONSENT_VERSIONS.privacy);
    expect(dated('terms').map((x) => x.f)).toEqual(['2026-11-10.md', '2026-11-01.md']);
    // v2는 고쳐 쓰지 않고 이전 판으로 보존(그 판에 동의한 기록이 가리키는 글)
    expect(read(`${SITE}/terms/2026-11-10.md`)).toMatch(/30일 안에 두 사람이 다시 연결하면/);
  });

  it('약관 v3 초안: 시행일 없음(사이트에 안 보임), 재연결 복구 대신 되살리기 없음·새 연결', () => {
    const md = read(`${SITE}/terms/draft-v3.md`);
    expect(front(md, 'version')).toBe('v3');
    expect(front(md, 'effective')).not.toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const body = noComments(md);
    expect(body).toMatch(/이용자가 되살릴 수 없어요/);
    expect(body).toMatch(/새로 연결해도 지워진 데이터는 돌아오지 않아요/);
    expect(body).toMatch(/삭제를 취소해도 연결은 다시 이어지지 않아요/);
    expect(body).toMatch(/지운 날부터 30일/);
    expect(body).toMatch(/결산표/);
  });
});

describe('가이드·체크리스트', () => {
  it('체크리스트 자산 공유는 파일별 숨기기와 공동 명의를 나눠 말함', () => {
    const md = noComments(read(`${APP}/checklist.md`));
    const item = /### share-assets[^\n]*\n([\s\S]*?)(?=\n### |\n## )/.exec(md)?.[1] ?? '';
    expect(item).toMatch(/공동 명의/);
    expect(item).toMatch(/파트너에게 숨기기/);
  });
});
