import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AddText } from './AddText';
import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';

export interface MenuAction {
  label: string;
  icon?: IconName;
  /** 지우기: 맨 아래, 구분선 뒤, danger 글자 */
  danger?: boolean;
  onSelect: () => void;
}

// ⋯ 동작 목록(docs/design/components/Menu.md). 4개까지, 지우기는 맨 아래.
// 키보드: ↑/↓ 이동, Enter 실행, Esc 닫고 여는 버튼으로. 바깥을 누르면 닫힘. 좁은 창 BottomSheet는 BottomSheet를 만들 때.
export function Menu({
  label,
  actions,
  button,
  align,
  open: openProp,
  onOpenChange,
  dropUp,
}: {
  label: string;
  actions: MenuAction[];
  /** 글자 버튼으로 열기(보조 버튼, 예: 오늘 띠 ‘추가’). 없으면 ⋯ */
  button?: string;
  /** 펼친 목록을 버튼 어느 끝에 맞출지. 글자 버튼 기본 왼쪽, ⋯ 기본 오른쪽(화면 오른쪽 끝의 글자 버튼은 'right') */
  align?: 'left' | 'right';
  /** 밖에서 열고 닫기(Ctrl+N 등) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 늘 여는 버튼 위로 펼친다(시트 맨 아래 줄처럼 아래에 주 버튼이 있을 때, 2026-12-29 ‘가장 마지막 줄만 위로’) */
  dropUp?: boolean;
}) {
  const [own, setOwn] = useState(false);
  const open = openProp ?? own;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => {
    const next = typeof v === 'function' ? v(open) : v;
    setOwn(next);
    onOpenChange?.(next);
  };
  const wrap = useRef<HTMLSpanElement>(null);
  const change = useRef(onOpenChange);
  change.current = onOpenChange;
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const pop = useRef<HTMLDivElement>(null);
  /**
   * 2026-12-29: 펼친 목록은 문서 맨 위에 fixed로 띄운다(portal). 바텀 시트 본문처럼 스크롤되는 상자 안에서
   * 열면 absolute 목록이 상자에 갇혀 잘리고 상자가 스크롤됐다(캘린더 날짜 시트 ⋯, 사용자 제보 ‘지우기가 이상하게 보임’).
   * 자리는 여는 버튼의 화면 좌표로 잡고, 스크롤·창 크기가 바뀌면 버튼을 따라 다시 잡는다
   */
  const [at, setAt] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const side = align ?? (button ? 'left' : 'right');
  useLayoutEffect(() => {
    if (!open || !wrap.current) {
      setAt(null);
      return;
    }
    const place = () => {
      const r = wrap.current?.getBoundingClientRect();
      if (!r) return;
      // 오른쪽 기준은 스크롤바를 뺀 너비로(innerWidth는 스크롤바를 포함해 목록이 왼쪽으로 밀렸다, 2026-12-29)
      const vw = document.documentElement.clientWidth;
      setAt(
        side === 'left' ? { top: r.bottom, left: r.left } : { top: r.bottom, right: vw - r.right },
      );
    };
    place();
    // 스크롤·창 크기가 바뀌면 여는 버튼을 따라 자리를 다시 잡는다(닫지 않는다 — 막 열릴 때 생기는 스크롤 이벤트에 바로 닫혀 버렸다, 2026-12-29)
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, side]);
  // 가장자리 보정(2026-11-23): 펼친 목록이 화면 왼쪽·오른쪽 밖으로 나가면 안쪽 8px에 맞춰 옮김
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    el.style.translate = '';
    const r = el.getBoundingClientRect();
    const edge = 8;
    const min = edge;
    const max = document.documentElement.clientWidth - edge;
    let dx = 0;
    if (r.left < min) dx = min - r.left;
    else if (r.right > max) dx = max - r.right;
    // 위로 뒤집기(2026-12-29): 부르는 쪽이 dropUp을 주면 늘(시트 맨 아래 줄), 아니면 화면 바닥을 넘을 때만
    let dy = 0;
    const btn = wrap.current?.getBoundingClientRect();
    const vh = document.documentElement.clientHeight;
    if (btn && (dropUp || r.bottom > vh - edge)) dy = -(r.height + btn.height + 8);
    if (dx || dy) el.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
  }, [open, at, dropUp]);
  const plain = actions.filter((a) => !a.danger);
  const danger = actions.filter((a) => a.danger);
  const all = [...plain, ...danger];

  useEffect(() => {
    // 목록은 자리(at)를 잡은 뒤에야 그려지므로 그때 첫 줄에 초점(2026-12-29: 그 전에 초점을 주면 Esc가 목록에 닿지 않았다)
    if (!open || !at) return;
    items.current[0]?.focus({ preventScroll: true });
    const off = (e: MouseEvent) => {
      if (wrap.current?.contains(e.target as Node) || pop.current?.contains(e.target as Node)) return;
      setOwn(false);
      change.current?.(false);
    };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open, at]);

  const close = () => {
    setOpen(false);
    wrap.current?.querySelector<HTMLButtonElement>('button')?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const i = items.current.findIndex((b) => b === document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = all.length;
      items.current[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus();
    }
  };
  const item = (a: MenuAction, i: number) => (
    <button
      key={a.label}
      ref={(el) => {
        items.current[i] = el;
      }}
      type="button"
      role="menuitem"
      className={a.danger ? 'hg-menu__item hg-menu__item--danger' : 'hg-menu__item'}
      onClick={() => {
        setOpen(false);
        a.onSelect();
      }}
    >
      {a.icon && <Icon name={a.icon} size={16} />}
      {a.label}
    </button>
  );

  return (
    <span ref={wrap} style={{ position: 'relative', display: 'inline-flex' }}>
      {button ? (
        <button
          type="button"
          className="hg-btn hg-btn--secondary"
          aria-label={/^\+\s/.test(button) ? button : undefined}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {/^\+\s/.test(button) ? <AddText>{button}</AddText> : button}
        </button>
      ) : (
        <IconButton
          icon="ellipsis"
          label={label}
          ghost
          className={open ? 'is-on' : undefined}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        />
      )}
      {open &&
        at &&
        createPortal(
          <div
            ref={pop}
            className="hg-menu hg-menu--actions"
            role="menu"
            aria-label={label}
            onKeyDown={onKey}
            style={{
              position: 'fixed',
              top: at.top,
              // 글자 버튼(‘추가’)은 버튼 왼쪽 끝에 맞춤(화면 왼쪽에 있어서 오른쪽 맞춤이면 밖으로 나감, 2026-11-03). ⋯은 오른쪽 맞춤
              ...(at.left !== undefined ? { left: at.left } : { right: at.right }),
              marginTop: 'var(--space-1)',
              // 바텀 시트 막(60) 위, 확인창 막(70) 아래
              zIndex: 65,
            }}
          >
            {plain.map((a, i) => item(a, i))}
            {danger.length > 0 && plain.length > 0 && (
              <div className="hg-menu__sep" role="separator" />
            )}
            {danger.map((a, i) => item(a, plain.length + i))}
          </div>,
          document.body,
        )}
    </span>
  );
}
