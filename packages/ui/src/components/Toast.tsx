import { useId, type ReactNode } from 'react';

// 잠깐 떴다 사라지는 알림. 4초, 행동이 있으면 6초(docs/design/components/Toast.md). 위치와 쌓기는 app의 ToastHost가 맡는다.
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
  const description = useId();
  return (
    <div className={className ? `hg-toast ${className}` : 'hg-toast'} role="status">
      <button
        type="button"
        className="hg-toast__dismiss"
        onClick={onDismiss}
        aria-describedby={description}
      >
        <span className="hg-toast__msg">{message}</span>
      </button>
      <span id={description} hidden>
        누르면 알림이 닫혀요
      </span>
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
