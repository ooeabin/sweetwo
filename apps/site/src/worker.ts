// 웹사이트 Worker(Cloudflare Workers 정적 자산 앞). 하는 일은 하나뿐:
// 초대 링크 /i/{코드}의 **공유 미리보기 제목**에 초대한 사람 호칭을 넣는다
// (“{이름}님이 진지하게 할 말이 있대요”, 2026-12-09 사용자 결정 ‘초대 흐름’ 4번, 28 공통 ‘초대 링크’).
// 그 밖의 모든 요청은 정적 자산 그대로 흘려보낸다(assets 바인딩).
//
// - 호칭은 Supabase RPC `invite_og(코드, 접속 주소 해시)` 하나로 받는다(31 보안 ‘초대 코드 보호’:
//   앱 미리보기와 상한을 나눠 둬서 크롤러가 긁어도 사람이 막히지 않음). 쓸 수 없는 초대면 null → 제목 그대로.
// - 무엇이든 잘못되면(설정 없음, 네트워크, 느림) **원래 페이지를 그대로** 보낸다. 미리보기 제목은 덤이라
//   그것 때문에 초대 화면이 안 열리면 안 된다. 그래서 0.8초 안에 답이 없으면 포기한다.
// - 같은 코드로 여러 번(사람 + 메신저·검색 크롤러) 들어오므로 만든 답을 10분 동안 Cloudflare 캐시에 둔다.
import { inviteCodeOf, ogTitle, withOgTitle } from './lib/invite-og';

/** Workers 런타임에만 있는 것들(@cloudflare/workers-types 없이 필요한 만큼만, mail-worker와 같은 방식) */
interface Ctx {
  waitUntil(promise: Promise<unknown>): void;
}
interface WorkerCaches {
  default: {
    match(request: Request): Promise<Response | undefined>;
    put(request: Request, response: Response): Promise<void>;
  };
}
const edgeCache = () => (caches as unknown as WorkerCaches).default;

export interface Env {
  /** 정적 자산(dist). wrangler.jsonc assets.binding */
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** 공개 값(wrangler.jsonc vars). 없으면 제목을 바꾸지 않음 */
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

const TIMEOUT_MS = 800;
const CACHE_SECONDS = 600;

/** 접속 주소를 sha256 16진수로(원래 값은 보내지 않음). 주소가 없으면 null */
export async function ipHash(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 초대한 사람 호칭. 못 받으면 null(제목을 바꾸지 않음) */
export async function inviterNickname(
  code: string,
  hash: string | null,
  env: Env,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  const stop = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const res = await fetchFn(`${env.SUPABASE_URL}/rest/v1/rpc/invite_og`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: env.SUPABASE_ANON_KEY,
        authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ p_code: code, p_ip_hash: hash }),
      signal: stop,
    });
    if (!res.ok) return null;
    const nickname: unknown = await res.json();
    return typeof nickname === 'string' && nickname.trim() !== '' ? nickname : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(request.url);
    const code = request.method === 'GET' ? inviteCodeOf(url.pathname) : null;
    // 초대 링크가 아니면(그리고 코드 형식이 아니면) 하던 대로 정적 자산이 처리한다(_redirects 포함)
    if (!code) return env.ASSETS.fetch(request);

    const cacheKey = new Request(new URL(`/i/${code}`, url).toString(), { method: 'GET' });
    const cached = await edgeCache().match(cacheKey);
    if (cached) return cached;

    // 초대 화면은 늘 같은 정적 페이지(/i/). _redirects에 기대지 않고 직접 가져온다
    const page = await env.ASSETS.fetch(new Request(new URL('/i/', url).toString(), request));
    const type = page.headers.get('content-type') ?? '';
    if (!page.ok || !type.includes('text/html')) return page;

    const nickname = await inviterNickname(code, await ipHash(request.headers.get('cf-connecting-ip')), env);
    const html = withOgTitle(await page.text(), ogTitle(nickname));
    const headers = new Headers(page.headers);
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.delete('content-length');
    headers.delete('etag');
    headers.set('cache-control', `public, max-age=${CACHE_SECONDS}`);
    const out = new Response(html, { status: page.status, headers });
    ctx.waitUntil(edgeCache().put(cacheKey, out.clone()));
    return out;
  },
};
