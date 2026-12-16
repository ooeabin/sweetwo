import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

// 아래에서 올라오는 시트(docs/design/components/BottomSheet.md). 좁은 창은 화면 아래에 붙고,
// 넓은 창은 가운데 카드. Esc, 막 누르기, 닫기 버튼으로 닫힘. 포커스는 시트 안에서 돈다.
export function BottomSheet({
  title,
  titleArt,
  onClose,
  closeLabel = '닫기',
  children,
  actions,
}: {
  title: string;
  /**
   * 제목 글자 앞 작은 그림(2026-12-16 사용자 결정 “바텀모달에 항목 이름 앞에도 항목 이모지”,
   * “냥 월 수입 금액같이 이름 나오는 곳에도 동일하게”). 그래픽이라 화면 읽기 이름은 제목 글자 그대로
   */
  titleArt?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  children?: ReactNode;
  /** 맨 아래 버튼(꽉 차게) */
  actions?: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !box.current) return;
      const els = [
        ...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input'),
      ];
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
  }, [onClose]);
  return (
    <div
      className="hg-scrim hg-scrim--sheet"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        className="hg-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
      >
        <span className="hg-sheet__handle" aria-hidden="true" />
        <div className="hg-sheet__head">
          <h2 id={id} className="hg-sheet__title">
            {titleArt && (
              <span className="hg-sheet__titleart" aria-hidden="true">
                {titleArt}
              </span>
            )}
            {title}
          </h2>
          <button
            type="button"
            className="hg-sheet__close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
        {children !== undefined && children !== null && children !== false && (
          <div className="hg-sheet__body">{children}</div>
        )}
        {actions && <div className="hg-sheet__actions">{actions}</div>}
      </div>
    </div>
  );
}
