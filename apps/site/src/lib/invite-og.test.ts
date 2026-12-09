import { describe, expect, it } from 'vitest';
import { inviteCodeOf, ogTitle, withOgTitle } from './invite-og';

describe('초대 링크 미리보기 제목(28 ‘초대 링크’, 2026-12-09 ‘초대 흐름’ 4번)', () => {
  it('주소에서 코드만 읽는다(형식이 아니면 안 읽음)', () => {
    expect(inviteCodeOf('/i/K7M2QX')).toBe('K7M2QX');
    expect(inviteCodeOf('/i/k7m2qx/')).toBe('K7M2QX');
    expect(inviteCodeOf('/i/')).toBe(null);
    expect(inviteCodeOf('/i/K7M2Q')).toBe(null); // 다섯 자
    expect(inviteCodeOf('/i/K7M2Q1')).toBe(null); // 헷갈리는 글자(1)
    expect(inviteCodeOf('/i/K7M2QX/extra')).toBe(null);
    expect(inviteCodeOf('/download')).toBe(null);
  });

  it('호칭이 있으면 이름이 들어간 제목, 없으면 쓰던 제목', () => {
    expect(ogTitle('찬우')).toBe('찬우님이 진지하게 할 말이 있대요');
    expect(ogTitle(null)).toBe('sweeTwo에 초대받았어요');
    expect(ogTitle('')).toBe('sweeTwo에 초대받았어요');
  });

  it('제목 자리 세 곳만 바꾸고 설명·이미지는 그대로', () => {
    const html =
      '<html><head><title>sweeTwo에 초대받았어요</title>' +
      '<meta name="description" content="앱을 설치한 뒤" />' +
      '<meta property="og:title" content="sweeTwo에 초대받았어요" />' +
      '<meta property="og:description" content="앱을 설치한 뒤" />' +
      '<meta name="twitter:title" content="sweeTwo에 초대받았어요" />' +
      '</head><body>sweeTwo에 초대받았어요</body></html>';
    const out = withOgTitle(html, ogTitle('찬우'));
    expect(out).toContain('<title>찬우님이 진지하게 할 말이 있대요</title>');
    expect(out).toContain('<meta property="og:title" content="찬우님이 진지하게 할 말이 있대요" />');
    expect(out).toContain('<meta name="twitter:title" content="찬우님이 진지하게 할 말이 있대요" />');
    expect(out).toContain('<meta property="og:description" content="앱을 설치한 뒤" />');
    // 본문 글자는 건드리지 않는다
    expect(out).toContain('<body>sweeTwo에 초대받았어요</body>');
  });

  it('호칭에 들어간 따옴표·꺾쇠는 그대로 글자로 보인다', () => {
    const out = withOgTitle('<title>x</title>', ogTitle('<"민&아">'));
    expect(out).toBe('<title>&lt;&quot;민&amp;아&quot;&gt;님이 진지하게 할 말이 있대요</title>');
  });
});
