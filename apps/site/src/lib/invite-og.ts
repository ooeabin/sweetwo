// 초대 링크 공유 미리보기 제목(28 공통 ‘초대 링크’, 2026-12-09 사용자 결정 ‘초대 흐름’ 4번).
// /i/{코드}는 정적 파일이 없어 모든 코드가 같은 제목이었다. Worker(`src/worker.ts`)가 코드로 호칭 하나를
// 받아 이 함수들로 제목만 바꿔 넣는다. 호칭을 못 받으면(만료·사용·막힘·오류) 바꾸지 않고 원래 제목 그대로.
import { inviteCopy } from './invite-copy';

/** 초대 코드 형식(앱 P-01·서버와 같은 규칙: 헷갈리는 I, O, 0, 1 없음) */
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

/** 주소에서 초대 코드(대문자). /i/{코드}가 아니거나 형식이 아니면 null */
export function inviteCodeOf(pathname: string): string | null {
  const m = /^\/i\/([^/]+)\/?$/.exec(pathname);
  const code = m?.[1]?.toUpperCase();
  return code && CODE.test(code) ? code : null;
}

/** 미리보기 제목. 호칭이 없으면 지금까지 쓰던 제목 그대로 */
export const ogTitle = (nickname: string | null | undefined): string =>
  nickname ? inviteCopy.invitedBy(nickname) : inviteCopy.invited;

/** 페이지의 제목 자리(탭 제목, og:title, twitter:title)만 바꿔 넣는다. 못 찾으면 그대로 */
export function withOgTitle(html: string, title: string): string {
  // 호칭은 사용자가 쓴 글자라 HTML에 넣기 전에 꼭 바꿔 둔다(제목·메타 값에 태그가 섞이지 않게)
  const safe = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${safe}</title>`)
    .replace(
      /(<meta\s+(?:property|name)="(?:og:title|twitter:title)"\s+content=")[^"]*(")/g,
      `$1${safe}$2`,
    );
}
