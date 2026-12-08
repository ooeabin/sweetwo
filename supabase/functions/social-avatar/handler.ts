// 이전 앱이 로그인 후 호출해도 소셜 계정 사진을 가져오지 않는다.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function handle(request: Request): Response {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method === 'POST') return new Response(null, { status: 204, headers: cors });
  return new Response('method', { status: 405, headers: cors });
}
