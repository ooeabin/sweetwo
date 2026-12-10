import { describe, expect, it } from 'vitest';
import { kakaoShareOn, shareInviteKakao } from './kakao-share';

// 키(VITE_KAKAO_JS_KEY)가 없는 환경에서는 카카오 공유를 켜지 않고,
// 부르는 쪽이 예전 길(기기 공유 창 → 링크 복사)로 가도록 false를 돌려준다(2026-12-10)
describe('카카오톡 공유(16 O-07, 키가 없을 때)', () => {
  it('키가 없으면 꺼진 상태', () => {
    expect(kakaoShareOn()).toBe(false);
  });

  it('키가 없으면 스크립트를 받지 않고 false', async () => {
    expect(
      await shareInviteKakao({ name: '찬우', code: 'K7M2QX', link: 'https://x/i/K7M2QX' }),
    ).toBe(false);
  });
});
