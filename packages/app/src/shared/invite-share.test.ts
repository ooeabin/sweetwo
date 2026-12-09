import { describe, expect, it } from 'vitest';
import { inviteCopy, inviteLink } from './invite-share';

describe('초대 공유 글(2026-12-09 사용자 결정 ‘초대 흐름’ 1번)', () => {
  it('보내는 사람이 고칠 수 없는 고정 문구 한 줄 + 코드 + 링크', () => {
    expect(inviteCopy.shareText('K7M2QX', inviteLink('K7M2QX'))).toBe(
      '우리 이제 미래를 좀 도모해 볼까 해…\nsweeTwo 초대 코드 K7M2QX\nhttps://app.sweetwo.kr/i/K7M2QX',
    );
  });
});
