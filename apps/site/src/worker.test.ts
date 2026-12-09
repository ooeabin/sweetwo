import { beforeAll, describe, expect, it, vi } from 'vitest';
import worker, { inviterNickname, ipHash, type Env } from './worker';

const PAGE =
  '<html><head><title>sweeTwo에 초대받았어요</title>' +
  '<meta property="og:title" content="sweeTwo에 초대받았어요" />' +
  '<meta name="twitter:title" content="sweeTwo에 초대받았어요" />' +
  '</head><body></body></html>';

const assets = (html = PAGE, ok = true) => ({
  fetch: vi.fn(async () =>
    ok
      ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      : new Response('nope', { status: 500 }),
  ),
});

/** Workers의 캐시 자리를 비워 둔 것으로 흉내(저장하지 않고 늘 비어 있음) */
beforeAll(() => {
  (globalThis as unknown as { caches: unknown }).caches = {
    default: { match: async () => undefined, put: async () => undefined },
  };
});

const ctx = { waitUntil: () => undefined };
const env = (over: Partial<Env> = {}): Env => ({
  ASSETS: assets(),
  SUPABASE_URL: 'https://db.example.com',
  SUPABASE_ANON_KEY: 'anon',
  ...over,
});
const get = (path: string) => new Request(`https://sweetwo.kr${path}`);

describe('웹사이트 Worker(28 ‘초대 링크’, 2026-12-09 ‘초대 흐름’ 4번)', () => {
  it('초대 링크가 아니면 정적 자산 그대로', async () => {
    const e = env();
    const res = await worker.fetch(get('/download'), e, ctx);
    expect(e.ASSETS.fetch).toHaveBeenCalledTimes(1);
    expect(await res.text()).toContain('sweeTwo에 초대받았어요');
  });

  it('호칭을 받으면 제목 세 곳이 바뀐다', async () => {
    const e = env();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('"찬우"'));
    const html = await (await worker.fetch(get('/i/K7M2QX'), e, ctx)).text();
    expect(html).toContain('<title>찬우님이 진지하게 할 말이 있대요</title>');
    expect(html).toContain('<meta property="og:title" content="찬우님이 진지하게 할 말이 있대요" />');
    expect(html).toContain('<meta name="twitter:title" content="찬우님이 진지하게 할 말이 있대요" />');
    vi.restoreAllMocks();
  });

  it('서버가 답하지 않으면(오류·만료) 쓰던 제목 그대로', async () => {
    const e = env();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('네트워크'));
    const html = await (await worker.fetch(get('/i/K7M2QX'), e, ctx)).text();
    expect(html).toContain('<title>sweeTwo에 초대받았어요</title>');
    vi.restoreAllMocks();
  });

  it('설정 값이 없으면 서버를 부르지 않는다', async () => {
    const f = vi.fn();
    expect(await inviterNickname('K7M2QX', null, { ASSETS: assets() }, f as typeof fetch)).toBe(null);
    expect(f).not.toHaveBeenCalled();
  });

  it('접속 주소는 sha256으로만 넘긴다', async () => {
    expect(await ipHash(null)).toBe(null);
    const hash = await ipHash('203.0.113.7');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('203');
  });
});
