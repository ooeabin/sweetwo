import { lastOfflineBlock, lastReadOnlyBlock } from '@sweetwo/api';
import { Toast, TOAST_MS } from '@sweetwo/ui';
import { useEffect, type CSSProperties } from 'react';
import { create } from 'zustand';
import { sharedCopy } from './copy';
import { speakMasked } from './masked-text';

// 토스트 하나씩(새 것이 이전 것을 바꿈). 시간은 디자인 Toast 규칙.
// **화면이 바뀌어도 닫지 않는다**(2026-12-14 사용자 제보 “약관 동의 토스트가 다음 화면 넘어가면 급하게
// 사라짐. 공통 수정 안 된 거 같은데?”): 뜬 토스트는 제 시간(4초, 행동 6초)을 채운다. 2026-11-11에는
// 경로가 바뀌면 닫고 carry를 준 것만 다음 화면 하나까지 남겼는데, 화면을 둘 이상 지나는 흐름
// (약관 → 초대 링크 → 합류)에서는 뜨자마자 사라졌다. 닫는 길은 시간, 본문·바깥 누르기, hideToast뿐이다
type ToastItem = {
  id: number;
  message: string;
  /**
   * 토스트 행동 버튼. 2026-12-04 사용자 결정으로 ‘되돌리기’는 전부 없앴다(지우기·떠나기는 확인창,
   * 값 수정은 그냥 저장). 남은 것은 ‘다시 시도’(저장 실패)와 ‘지금 업데이트’(보기만 모드)뿐
   */
  action?: { label: string; onClick: () => void };
};
const useToastStore = create<{
  current: ToastItem | null;
  show: (t: Omit<ToastItem, 'id'>) => void;
  hide: () => void;
}>((set) => ({
  current: null,
  show: (t) => set({ current: { ...t, id: Date.now() } }),
  hide: () => set({ current: null }),
}));

/**
 * 인터넷이 없어 방금 쓰기가 막혔으면(api lastOfflineBlock, 3초 안) 화면의 실패 안내 대신
 * “인터넷에 연결되면 할 수 있어요”(다시 시도 없음). 오프라인은 볼 수만 있음(30 동기화 4장)
 */
let quiet: ReturnType<typeof setTimeout> | null = null;
export const toast = (message: string, retry?: ToastItem['action']) => {
  if (quiet) return;
  const blocked = Date.now() - lastOfflineBlock() < 3000;
  // 보기만 모드(A-01 ‘업데이트 없이 보기만 할게요’)에서 막힌 쓰기: 실패 안내 대신 13-12 문구 + ‘지금 업데이트’
  const readOnly = Date.now() - lastReadOnlyBlock() < 3000;
  useToastStore
    .getState()
    .show(
      blocked
        ? { message: sharedCopy.needOnline }
        : readOnly
          ? { message: sharedCopy.readOnly, action: updateAction() }
          : { message, action: retry },
    );
};

/** 앱 받기 페이지(스토어 버튼)로. 모바일은 앱 안 브라우저 */
const DOWNLOAD_URL = 'https://sweetwo.kr/download';
const updateAction = (): ToastItem['action'] => ({
  label: sharedCopy.updateNow,
  onClick: () => {
    const b = typeof window === 'undefined' ? undefined : window.sweetwo;
    if (b?.openUrl) void b.openUrl(DOWNLOAD_URL);
    else window.open(DOWNLOAD_URL, '_blank', 'noopener');
  },
});

/**
 * 떠 있는 토스트 닫기(2026-11-09 W-12: 달성 축하로 넘어가기 전에 체크 토스트를 닫음).
 * quietMs를 주면 그동안 새 토스트도 띄우지 않음(체크 토스트가 축하로 넘어간 뒤에 늦게 뜨지 않게)
 */
export const hideToast = (quietMs = 0) => {
  if (quiet) clearTimeout(quiet);
  quiet = quietMs > 0 ? setTimeout(() => (quiet = null), quietMs) : null;
  useToastStore.getState().hide();
};

/**
 * 결과 알림이 없던 서버 동작(2026-11-06): 실패하면 “저장하지 못했어요”(13 공통 상태 10번).
 * 성공은 화면이 바로 바뀌어 따로 알리지 않음
 */
export const quietly = (p: Promise<unknown>) => {
  void p.catch(() => toast(sharedCopy.saveFailed));
};

/**
 * 떠 있는 토스트는 자리를 지킨다(2026-12-11 사용자 제보 “토스트가 없어졌다가 다시 뜸”).
 * 토스트는 아래 고정 바 위에 뜨는데(`--hg-bottom-bar-h`), 화면이 바뀌는 **한 프레임** 동안
 * 떠나는 화면의 바는 사라지고 새 화면의 바는 아직 없어 값이 빈다. 그때 토스트가 64px 아래로
 * 뚝 떨어졌다 돌아와 ‘없어졌다 다시 뜨는’ 것처럼 보였다(재어 봄: 58ms 84px → 59ms 빈 값 → 65ms 84px).
 * 그래서 **토스트가 뜬 순간의 바 높이를 바닥선(`--hg-toast-floor`)으로 들고 있는다**.
 * 고정이 아니라 **바닥선**인 까닭: 바 없는 화면에서 뜬 토스트가 버튼이 있는 화면으로 가면
 * 버튼을 가리지 않게 더 올라가야 한다(로그아웃 → A-02). 내려가는 것만 막는다.
 * 화면마다 따로 처리하지 않는다 — 모든 토스트가 이 틀 하나를 거친다.
 */
const snapshots = new Map<number, string>();
function barAtShow(id: number): CSSProperties {
  let v = snapshots.get(id);
  if (v === undefined) {
    const root = typeof document === 'undefined' ? null : document.documentElement;
    v = (root && getComputedStyle(root).getPropertyValue('--hg-bottom-bar-h').trim()) || '0px';
    snapshots.clear(); // 토스트는 하나씩만 뜬다(새 것이 이전 것을 바꿈)
    snapshots.set(id, v);
  }
  return { '--hg-toast-floor': v } as CSSProperties;
}

export function ToastHost() {
  const { current, hide } = useToastStore();
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(hide, current.action ? TOAST_MS.withAction : TOAST_MS.plain);
    return () => clearTimeout(t);
  }, [current, hide]);
  if (!current) return null;
  return (
    <div aria-live="polite" className="hg-toasts" style={barAtShow(current.id)}>
      <Toast
        key={current.id}
        message={speakMasked(current.message)}
        onDismiss={hide}
        action={current.action}
      />
    </div>
  );
}
