import { Button, CodeCells, IconButton } from '@sweetwo/ui';
import { useId } from 'react';
import { track } from './analytics';
import { toast } from './toast';

// 초대 코드 보내기(16 O-07, 25 S-12 공통, 2026-11-11 QA 3구간 D6·D9): 6자 코드 상자(누르면 복사) + ‘링크 복사’ + ‘카톡으로 보내기’.
// 공유: 모바일 앱은 브리지 shareText(Android WebView에는 navigator.share가 없음), 브라우저는 navigator.share, 둘 다 없으면 링크 복사.
// 복사를 못 하면 Toast(아무 반응 없던 것, S3-12)

export const inviteCopy = {
  codeLabel: '초대 코드',
  copyLink: '링크 복사',
  sendKakao: '카톡으로 보내기',
  recommended: '추천!!', // 보내기 버튼 위 검정 꼬리표(2026-12-09 사용자 결정, A-02 ‘최근 사용’과 같은 모양)
  copied: '복사했어요', // [확인 필요] 복사 토스트
  copyFailed: '복사하지 못했어요. 코드를 직접 입력해서 보내 주세요', // [확인 필요] 2026-11-11 S3-12
  making: '초대 코드를 만드는 중',
  /** 공유 글(2026-11-10 S2-05, 2026-12-09 사용자 결정 ‘초대 흐름’ 1번): 보내는 사람의 말로 건네는
   * **고정 문구** 한 줄(보내는 사람이 고치지 않는다) + 코드 + 링크. 카톡 미리보기 제목이 누가 보냈는지 말해 주고
   * (28 ‘초대 링크’), 앱 P-01도 같은 문장을 제목으로 보여 준다 */
  shareText: (code: string, link: string) =>
    `우리 이제 미래를 좀 도모해 볼까 해…\nsweeTwo 초대 코드 ${code}\n${link}`,
};

/** 초대 링크(웹 A-07). 앱이 깔려 있으면 sweetwo://i/{code}로도 열린다. */
export const inviteLink = (code: string) => `https://app.sweetwo.kr/i/${code}`;

export type InviteEntry = 'onboarding' | 'home' | 'settings';
type Channel = 'code' | 'link' | 'share';

async function copyText(t: string) {
  try {
    await navigator.clipboard.writeText(t);
    toast(inviteCopy.copied);
    return true;
  } catch {
    toast(inviteCopy.copyFailed);
    return false;
  }
}

/** 보내기 동작 셋. 보낸 뒤(복사, 공유 성공) onSent + invite_sent(32 4-3) */
export function inviteActions(o: {
  code: string | undefined;
  entry: InviteEntry;
  onSent?: (channel: Channel) => void;
}) {
  const sent = (channel: Channel) => {
    track('invite_sent', { channel, entry: o.entry });
    o.onSent?.(channel);
  };
  const copyAndMark = async (t: string, channel: 'code' | 'link') => {
    if (await copyText(t)) sent(channel);
  };
  return {
    copyCode: () => (o.code ? copyAndMark(o.code, 'code') : Promise.resolve()),
    copyLink: () => (o.code ? copyAndMark(inviteLink(o.code), 'link') : Promise.resolve()),
    share: async () => {
      if (!o.code) return;
      const url = inviteLink(o.code);
      const text = inviteCopy.shareText(o.code, url);
      const bridge = typeof window === 'undefined' ? undefined : window.sweetwo;
      if (bridge?.shareText) {
        if ((await bridge.shareText({ text })) === 'shared') sent('share');
        return;
      }
      if (typeof navigator.share === 'function') {
        await navigator
          .share({ text })
          .then(() => sent('share'))
          .catch(() => undefined);
        return;
      }
      await copyAndMark(url, 'link');
    },
  };
}

/** 6자 코드 상자(O-07과 같은 모양, D9). 2026-11-11 한 글자씩 칸(CodeCells, 넣는 칸과 같은 모양). 누르면 복사.
 * 2026-11-16: 아래 “눌러서 복사” 글 대신 상자 옆 복사 아이콘 버튼(접근성 이름 ‘코드 복사’) */
export function InviteCodeBox({ code, onCopy }: { code: string | undefined; onCopy: () => void }) {
  // 2026-12-07 사용자 결정 “복사 아이콘 필요 없어 보임”: 칸 묶음 자체가 누르면 복사되는 버튼이고
  // 바로 아래 ‘링크 복사’도 있어 옆 복사 아이콘 버튼은 같은 일을 한 번 더 했다
  return (
    <div className="hg-row" style={{ alignItems: 'center' }}>
      <button
        type="button"
        className="hg-invite-code"
        aria-label={
          code
            ? `${inviteCopy.codeLabel} ${code.split('').join(' ')}, 누르면 복사`
            : inviteCopy.making
        }
        onClick={() => code && onCopy()}
      >
        <CodeCells value={code ?? ''} />
      </button>
    </div>
  );
}

/**
 * 조용한 초대 코드 한 줄(2026-12-09 사용자 결정 ‘초대 코드는 한 줄로’): 보내기 버튼 아래
 * “초대 코드 E9RXG4 복사”. 주인공은 보내기(링크·카톡)이고, 코드는 링크를 못 쓰는 사람을 위한
 * 보조 수단이라 13px 회색 한 줄로 둔다(설정 S-12의 초대 관리 카드는 코드가 주제라 칸 묶음 그대로).
 * 코드를 아직 못 만들었으면 줄 자체를 그리지 않는다(빈 자리를 두지 않음)
 */
export function InviteCodeLine({ code, onCopy }: { code: string | undefined; onCopy: () => void }) {
  if (!code) return null;
  return (
    <p className="hg-invite-codeline">
      <span>{`${inviteCopy.codeLabel} ${code}`}</span>
      {/* 2026-12-09 사용자 결정 “복사는 아이콘으로”: 글자 버튼 대신 조용한 아이콘(누르는 칸 44px) */}
      <IconButton
        icon="copy"
        ghost
        label={`${inviteCopy.codeLabel} ${code.split('').join(' ')}, 누르면 복사`}
        onClick={onCopy}
      />
    </p>
  );
}

/** ‘링크 복사’(보조) + ‘카톡으로 보내기’(주) 한 줄(O-07 2026-11-03) */
export function InviteButtons({
  disabled,
  onLink,
  onShare,
  size,
}: {
  disabled?: boolean;
  onLink: () => void;
  onShare: () => void;
  size?: 'sm';
}) {
  // 2026-12-09 사용자 결정: 보내는 길이 둘(코드·링크)이라 권하는 쪽을 검정 꼬리표로 알려 준다
  // (A-02 ‘최근 사용’과 같은 모양 `hg-auth__recent`, 읽는 이름은 aria-describedby로)
  const tipId = useId();
  return (
    <div className="hg-row hg-row--fill">
      <Button variant="secondary" size={size} disabled={disabled} onClick={onLink}>
        {inviteCopy.copyLink}
      </Button>
      <Button
        variant="primary"
        size={size}
        disabled={disabled}
        aria-describedby={tipId}
        onClick={onShare}
      >
        {inviteCopy.sendKakao}
        <span id={tipId} className="hg-auth__recent hg-auth__recent--away" aria-hidden="true">
          {inviteCopy.recommended}
        </span>
      </Button>
    </div>
  );
}
