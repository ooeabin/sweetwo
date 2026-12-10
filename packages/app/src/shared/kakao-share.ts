import { inviteCardCopy } from './invite-copy';

/**
 * 카카오톡 공유(2026-12-10 사용자 결정 “카톡으로 보내기 누르면 카톡으로 연결돼야지”).
 * 기기 공유 창(‘어디로 보낼까요?’)을 한 번 더 고르지 않고 **바로 카카오톡 채팅방 고르기**로 간다.
 *
 * - 카카오 JavaScript SDK를 처음 쓸 때만 내려받아(스크립트 한 개) `Kakao.Share.sendDefault`로 보냄.
 * - 키(`VITE_KAKAO_JS_KEY`, 공개 값)가 없으면 **아무것도 하지 않고 false**를 돌려준다 →
 *   부르는 쪽이 예전 길(기기 공유 창 → 링크 복사)로 간다. 키가 들어오기 전에도 앱은 그대로 돈다.
 * - 보내는 것은 미리보기 카드(제목·설명·그림·버튼)와 링크뿐. 금액·이메일은 보내지 않는다(31 보안).
 * - 앱(WebView)에서는 카카오가 `kakaolink://`로 앱을 여는데, 그 스킴을 네이티브가 받아 줘야 한다
 *   (네이티브 연동 전에는 여기서 실패해도 아래 폴백으로 내려간다).
 */
const KEY = (import.meta.env.VITE_KAKAO_JS_KEY as string | undefined)?.trim();
const SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.6/kakao.min.js';
// 내려받은 파일을 직접 해시해 둔 값(sha384). 버전을 올리면 다시 계산한다
const SDK_HASH = 'sha384-WAtVcQYcmTO/N+C1N+1m6Gp8qxh+3NlnP7X1U7qP6P5dQY/MsRBNTh+e1ahJrkEm';

interface KakaoSdk {
  isInitialized(): boolean;
  init(key: string): void;
  Share: { sendDefault(settings: Record<string, unknown>): void };
}
declare global {
  interface Window {
    Kakao?: KakaoSdk;
  }
}

/** 카카오 공유를 쓸 수 있는 설정인지(키가 있는지) */
export const kakaoShareOn = () => !!KEY;

let loading: Promise<KakaoSdk | null> | null = null;
function loadSdk(): Promise<KakaoSdk | null> {
  if (window.Kakao) return Promise.resolve(window.Kakao);
  loading ??= new Promise<KakaoSdk | null>((resolve) => {
    const el = document.createElement('script');
    el.src = SDK;
    el.integrity = SDK_HASH;
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(window.Kakao ?? null);
    el.onerror = () => resolve(null);
    document.head.append(el);
  }).finally(() => {
    loading = null;
  });
  return loading;
}

/**
 * 초대를 카카오톡으로 보냄. 보냈으면 true, 못 하면 false(부르는 쪽이 예전 길로).
 * ‘보냈다’는 것은 카카오 창을 열었다는 뜻이고, 상대를 고르지 않고 닫았는지는 알 수 없다(카카오가 알려 주지 않음).
 */
export async function shareInviteKakao(o: {
  name: string;
  code: string;
  link: string;
}): Promise<boolean> {
  if (!KEY) return false;
  try {
    const sdk = await loadSdk();
    if (!sdk) return false;
    if (!sdk.isInitialized()) sdk.init(KEY);
    sdk.Share.sendDefault({
      objectType: 'feed',
      content: {
        title: inviteCardCopy.title(),
        description: inviteCardCopy.body(o.name),
        imageUrl: inviteCardCopy.image,
        link: { mobileWebUrl: o.link, webUrl: o.link },
      },
      buttons: [
        { title: inviteCardCopy.button, link: { mobileWebUrl: o.link, webUrl: o.link } },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
