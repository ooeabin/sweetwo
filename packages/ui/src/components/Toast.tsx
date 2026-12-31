import { useEffect, useRef, type ReactNode } from 'react';
import { useExitGhost } from './exit-ghost';

// 잠깐 떴다 사라지는 알림. 4초, 행동이 있으면 6초(docs/design/components/Toast.md). 위치와 쌓기는 app의 ToastHost가 맡는다.

/**
 * 토스트 바깥을 누르면 닫기(2026-12-11 사용자 결정 “토스트 뜨고 그 외 화면 터치하면 토스트 없어지게, 공통으로”).
 * - **0.4초 유예**: 버튼을 누른 손가락이 떨어지며 바로 닫혀 메시지를 못 읽는 일을 막는다
 * - **행동 버튼이 있는 토스트는 제외**(‘다시 시도’·‘지금 업데이트’): 바깥을 눌러 닫히면 그 기회가 사라진다
 * - 누른 동작 자체는 막지 않는다(토스트는 화면을 막는 것이 아니다): 닫기만 하고 그 터치는 그대로 통한다
 */
const OUTSIDE_GRACE_MS = 400;

function useDismissOnOutside(
  ref: { current: HTMLElement | null },
  onDismiss: () => void,
  enabled: boolean,
) {
  // 닫는 함수가 매번 새로 와도 듣는 사람을 다시 붙이지 않게(유예가 처음부터 다시 돌면 안 됨)
  const latest = useRef(onDismiss);
  latest.current = onDismiss;
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    let armed = false;
    const t = setTimeout(() => (armed = true), OUTSIDE_GRACE_MS);
    const onPointerDown = (e: PointerEvent) => {
      if (!armed) return;
      const el = ref.current;
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      latest.current();
    };
    // 캡처 단계: 중간에서 전파를 막는 화면(시트·서랍)에서도 닫힌다
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [enabled, ref]);
}

export function Toast({
  message,
  onDismiss,
  action,
  className,
}: {
  message: ReactNode;
  onDismiss: () => void;
  action?: { label: string; onClick: () => void };
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  useDismissOnOutside(ref, onDismiss, !action);
  // 사라질 때 16px 내려가며 옅어짐(2026-12-31). 자리를 쥔 hg-toasts가 같이 떼어지므로 껍데기도 복제
  useExitGhost(ref, true);
  return (
    <div
      ref={ref}
      className={className ? `hg-toast ${className}` : 'hg-toast'}
      role="status"
    >
      <button
        type="button"
        className="hg-toast__dismiss"
        onClick={onDismiss}
        aria-description="누르면 알림이 닫혀요"
      >
        <span className="hg-toast__msg">{message}</span>
      </button>
      {action && (
        <button
          type="button"
          className="hg-btn hg-btn--link"
          onClick={() => {
            onDismiss();
            action.onClick();
          }}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export const TOAST_MS = { plain: 4000, withAction: 6000 } as const;
