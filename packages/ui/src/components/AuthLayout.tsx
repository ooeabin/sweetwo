import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Illustration } from './Illustration';
import { Sentences } from './Sentences';
import { Toast } from './Toast';

// 로그인, 가입 화면 틀(docs/design/components/AuthLayout.md)
export function AuthLayout({
  media,
  art,
  alert,
  toast,
  actionsRow,
  title,
  help,
  actions,
  note,
  onBack,
  backLabel = '이전',
  children,
  className,
}: {
  media?: ReactNode;
  /**
   * 상태 그림(Illustrations 이름, 96px). 그림 파일이 아직 없으면(2D 그림 ‘나중 과제’) 같은 크기의 회색 빈 자리(hg-artslot).
   * 2026-11-10 아이콘 원(hg-auth__icon)을 없애고 빈 자리로 되돌림(사용자 결정, 그림은 나중에 만듦)
   */
  art?: string;
  /** 버튼 묶음 바로 위 안내 띠(취소, 충돌, 오프라인, 실패) */
  alert?: ReactNode;
  /** 버튼 묶음 바로 위에 잠깐 뜨는 알약(소비자가 시간이 지나면 지움) */
  toast?: { message: ReactNode; onDismiss: () => void };
  /** 버튼 두 개를 가로로(보조 1 : 주 2) */
  actionsRow?: boolean;
  title: ReactNode;
  help?: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
  onBack?: () => void;
  /** 넓은 창에 보이는 뒤로 글자(꺾쇠 아이콘 대신) */
  backLabel?: string;
  children?: ReactNode;
  className?: string;
}) {
  // 아래에 붙은 버튼 묶음(과 그 위 안내 띠)이 있으면 그 위쪽까지의 높이를 --hg-bottom-bar-h로 알려 Toast가 버튼을 가리지 않고 그 위로 뜸
  // (docs/design/components/Toast.md ‘아래 고정 바’, 2026-11-25 구역 7). 태블릿 가운데 묶음처럼 화면 아래에 붙지 않으면 알리지 않음(Toast 기본 자리)
  const ref = useRef<HTMLElement>(null);
  const hasActions = !!actions;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !hasActions) return;
    const root = document.documentElement;
    const set = () => {
      const parts = el.querySelectorAll(':scope > .hg-auth__alert, :scope > .hg-auth__actions');
      let top = Infinity;
      let bottom = 0;
      parts.forEach((x) => {
        const r = x.getBoundingClientRect();
        top = Math.min(top, r.top);
        bottom = Math.max(bottom, r.bottom);
      });
      const edge = window.innerHeight - bottom;
      if (parts.length && edge < 160 && top < window.innerHeight)
        root.style.setProperty('--hg-bottom-bar-h', `${Math.round(window.innerHeight - top)}px`);
      else root.style.removeProperty('--hg-bottom-bar-h');
    };
    set();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set);
    ro?.observe(el);
    window.addEventListener('resize', set);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', set);
      root.style.removeProperty('--hg-bottom-bar-h');
    };
  }, [hasActions, alert]);
  return (
    <main ref={ref} className={className ? `hg-auth ${className}` : 'hg-auth'}>
      {onBack && (
        <div className="hg-auth__back">
          <IconButton icon="chevron-left" label="뒤로" ghost className="hg-back" onClick={onBack} />
          <button type="button" className="hg-btn hg-btn--ghost hg-auth__backtext" onClick={onBack}>
            <Icon name="chevron-left" size={16} />
            {backLabel}
          </button>
        </div>
      )}
      {art && <Illustration name={art} className="hg-auth__art" />}
      {media}
      <div className="hg-auth__head">
        {/* 가운데 정렬 안내는 문장마다 새 줄(2026-12-02 사용자 결정, Sentences.md) */}
        <h1 className="hg-auth__title">
          <Sentences>{title}</Sentences>
        </h1>
        {help && (
          <p className="hg-auth__help">
            <Sentences>{help}</Sentences>
          </p>
        )}
      </div>
      {children}
      {alert && (
        <div className="hg-banner hg-banner--info hg-auth__alert" role="status">
          <Icon name="info" size={16} />
          <span>{alert}</span>
        </div>
      )}
      {actions && (
        <div className={actionsRow ? 'hg-auth__actions hg-auth__actions--row' : 'hg-auth__actions'}>
          {toast && (
            <Toast className="hg-auth__toast" message={toast.message} onDismiss={toast.onDismiss} />
          )}
          {actions}
        </div>
      )}
      {note && (
        <p className="hg-auth__note" role="status">
          <Sentences>{note}</Sentences>
        </p>
      )}
    </main>
  );
}
