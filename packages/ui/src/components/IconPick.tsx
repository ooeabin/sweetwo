import { useRef, type KeyboardEvent } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { Illustration, hasIllustration } from './Illustration';

// IconPick(docs/design/components/IconPick.md, 2026-12-18 사용자 결정 ‘직접 정하기 아이콘’):
// 아이콘 하나 고르기 격자(4칸 × 3줄 = 12개, 스크롤·탭 없음). 칸 = 그림 40만
// (2026-12-28 사용자 결정 ‘아이콘만 남겨 줘’: 보이는 이름표는 없앴다. 이름은 화면 읽기 aria-label로 남고,
//  그림 파일이 없는 칸만 이름표가 대신 나온다).
// 고른 칸은 앱 공통 ‘카드 줄 테두리형’과 같은 표시(옅은 오렌지 판 + 오렌지 테두리 + 오렌지 체크 원).
// 화면 읽기는 라디오 그룹(role="radiogroup"/"radio"), 키보드는 방향키로 옮기며 고름(Tab은 그룹에 한 번만 멈춤).
// 그림 파일이 없는 칸은 이름표만 남는다(그림 자리만 비움, 칸은 고를 수 있어야 하므로)
export function IconPick<K extends string>({
  label,
  items,
  value,
  onChange,
  columns = 4,
}: {
  /** 그룹 이름(질문 “아이콘”). 화면에 보이는 질문 글자는 소비자가 그림 */
  label: string;
  /** 칸: 그림 키(= 파일 이름) + 이름표 */
  items: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  /** 한 줄 칸 수(기본 4) */
  columns?: 3 | 4;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(
    0,
    items.findIndex((it) => it.key === value),
  );
  const move = (to: number) => {
    const n = items.length;
    const i = ((to % n) + n) % n;
    const it = items[i];
    if (!it) return;
    onChange(it.key);
    refs.current[i]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: columns,
      ArrowUp: -columns,
    };
    if (e.key in step) {
      e.preventDefault();
      move(i + (step[e.key] ?? 0));
    } else if (e.key === 'Home') {
      e.preventDefault();
      move(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      move(items.length - 1);
    }
  };
  return (
    <div
      className={cx('hg-iconpick', columns === 3 && 'hg-iconpick--cols3')}
      role="radiogroup"
      aria-label={label}
    >
      {items.map((it, i) => {
        const on = i === at;
        return (
          <button
            key={it.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={it.label}
            tabIndex={on ? 0 : -1}
            className={cx('hg-iconpick__item', on && 'is-on')}
            onClick={() => onChange(it.key)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {hasIllustration(it.key) ? (
              <Illustration name={it.key} className="hg-iconpick__art" />
            ) : (
              // 그림이 아직 없는 칸은 빈 칸이 되지 않게 이름표로 대신한다
              <span className="hg-iconpick__label" aria-hidden="true">
                {it.label}
              </span>
            )}
            {on && (
              <span className="hg-iconpick__check" aria-hidden="true">
                <Icon name="check" size={16} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
