import { strictEqual } from 'node:assert';
import { handle } from './handler.ts';

Deno.test('이전 앱이 제공자 토큰을 보내도 사진을 반환하지 않는다', async () => {
  const response = handle(new Request('https://example.test/social-avatar', {
    method: 'POST',
    body: JSON.stringify({ provider: 'google', token: 'unused' }),
  }));
  strictEqual(response.status, 204);
  strictEqual(await response.text(), '');
  strictEqual(response.headers.get('Access-Control-Allow-Origin'), '*');
});

Deno.test('이전 앱의 CORS 사전 요청을 계속 지원한다', () => {
  const response = handle(new Request('https://example.test/social-avatar', { method: 'OPTIONS' }));
  strictEqual(response.ok, true);
  strictEqual(response.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
});
