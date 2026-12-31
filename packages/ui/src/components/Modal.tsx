import { useEffect, useId, useRef } from 'react';
import { Button } from './Button';
import { useExitGhost } from './exit-ghost';

// 되돌릴 수 없는 행동 앞의 확인(docs/design/components/Modal.md): 영구 삭제, 연결 끊기, 계정 삭제만.
// 실행 버튼은 danger, 오른쪽 끝. Esc·바깥 누르면 취소, 포커스는 모달 안에.
export function Modal({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
  tone = 'danger',
  bodyTone,
  note,
}: {
  title: string;
  body?: string;
  /** 본문 아래 작은 회색 한 줄(13 stone, 2026-12-31 자산 순위 첫 비교 확인창 “첫 비교는 광고 없이 볼 수 있어요.”) */
  note?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
  /** 실행 버튼 색. 되돌릴 수 있는 바꾸기 확인(P-04 관리 방식, 2026-11-09 round 3)은 primary, 그 밖에는 danger */
  tone?: 'danger' | 'primary';
  /** 본문 글자색. 더 세게 알려야 하는 지우기(이미 체크한 줄)는 'danger'(2026-12-18 사용자 결정) */
  bodyTone?: 'danger';
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useExitGhost(root); // 닫힐 때 12px 아래·98%로 돌아가며 사라짐(열림의 반대)
  // 2026-12-18 제보 “한 글자 쓰고 아웃 포커스”: 닫기 함수가 바뀔 때마다 이 효과가 다시 돌면
  // 그때마다 포커스를 되돌려 입력이 끊긴다. 함수는 ref로 들고 효과는 열 때 한 번만 돈다
  const cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel.current();
      if (e.key !== 'Tab' || !box.current) return;
      const els = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
      const first = els[0];
      const last = els[els.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, []);
  return (
    <div
      ref={root}
      className="hg-scrim"
      // 2026-12-28 사용자 제보 ‘컨펌창이 바텀 시트 아래로 뜬다’: 시트(60)보다 위에
      style={{ position: 'fixed', inset: 0, zIndex: 70 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={box}
        className="hg-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={
          [body ? `${id}-b` : '', note ? `${id}-n` : ''].filter(Boolean).join(' ') || undefined
        }
      >
        <h2 id={`${id}-t`} className="hg-modal__title">
          {title}
        </h2>
        {body && (
          <p
            id={`${id}-b`}
            className={bodyTone ? `hg-modal__body hg-modal__body--${bodyTone}` : 'hg-modal__body'}
          >
            {body}
          </p>
        )}
        {note && (
          <p id={`${id}-n`} className="hg-help hg-modal__note">
            {note}
          </p>
        )}
        <div className="hg-modal__actions">
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={tone} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
