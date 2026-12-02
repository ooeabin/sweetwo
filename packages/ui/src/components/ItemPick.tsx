import { Icon } from './Icon';
import { Illustration } from './Illustration';
import { cx } from './cx';

/**
 * 그림 타일로 항목 하나 고르기(docs/design/components/ItemPick.md, 2026-12-02 사용자 결정).
 * 스테퍼 1단계 ‘무엇을 모을까요?’처럼 선택지가 많고 항목마다 그림이 있는 자리.
 * 주제 묶음 머리로 끊어 2열 격자, 맨 끝은 ‘직접 정하기’ 타일(점선).
 *
 * 그림은 파일이 없으면 그리지 않는다(`Illustration`이 null, DESIGN ‘그림 원칙’):
 * 회색 빈 자리를 만들지 않고 이름만 보인다.
 */
export interface PickItem {
  key: string;
  name: string;
  /** 그림 키(packages/ui/src/assets/illustrations/<키>.webp). 파일이 없으면 이름만 */
  art?: string;
}

export function ItemPick({
  groups,
  value,
  onPick,
  custom,
  label,
}: {
  /** 주제 묶음(머리 + 타일). 머리가 없으면(맨 위 ‘추천’) title을 비움 */
  groups: { title?: string; items: readonly PickItem[] }[];
  /** 고른 항목 key(없으면 null) */
  value: string | null;
  onPick: (item: PickItem) => void;
  /** 맨 끝 ‘직접 정하기’ 타일 */
  custom?: { key: string; label: string; onPick: () => void };
  /** 격자 전체 이름(화면 읽기) */
  label: string;
}) {
  const tile = (it: PickItem) => (
    <button
      key={it.key}
      type="button"
      aria-pressed={value === it.key}
      className={cx('hg-pick__item', value === it.key && 'is-on')}
      onClick={() => onPick(it)}
    >
      {/* 그림 파일이 없으면 Illustration이 null이라 자리째 없어짐(빈 칸을 만들지 않음).
          감싸는 span을 두면 빈 칸이 남아 타일만 커지므로 className을 그림에 바로 준다 */}
      {it.art && <Illustration name={it.art} className="hg-pick__art" />}
      <span>{it.name}</span>
    </button>
  );
  return (
    <div className="hg-stack" role="group" aria-label={label}>
      {/* 빈 묶음은 머리만 남으므로 그리지 않는다(이미 있는 이름이 걸러져 묶음이 빌 수 있음) */}
      {groups
        .filter((g) => g.items.length > 0)
        .map((g, i) => (
          <div key={g.title ?? `g${i}`} className="hg-stack">
            {g.title && <p className="hg-pick__head">{g.title}</p>}
            <div className="hg-pick">{g.items.map(tile)}</div>
          </div>
        ))}
      {custom && (
        <div className="hg-pick">
          <button
            type="button"
            aria-pressed={value === custom.key}
            className={cx('hg-pick__item', value === custom.key && 'is-on')}
            onClick={custom.onPick}
          >
            <span className="hg-pick__art hg-pick__art--custom" aria-hidden="true">
              <Icon name="plus" size={24} />
            </span>
            <span>{custom.label}</span>
          </button>
        </div>
      )}
    </div>
  );
}
