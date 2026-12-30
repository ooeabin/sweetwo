import { BottomSheet, ChoiceCards, Icon, ListRow } from '@sweetwo/ui';
import { useState } from 'react';

// 휴대폰 기본 드롭다운 대신: 줄(이름 + 오른쪽 지금 값 ›) → 누르면 아래 시트에서 하나 고름(2026-11-03, P-02a와 같은 방식).
// 줄은 hg-list 안에 둠. 고르면 시트가 닫히고 바로 onChange.
export function SheetSelect<V extends string | number>({
  label,
  rowLabel,
  value,
  options,
  nameOf,
  subOf,
  onChange,
  disabled,
  line,
}: {
  /** 시트 제목, 선택 묶음 이름(화면 읽기) */
  label: string;
  /** 줄 왼쪽 이름. 없으면 고른 값 이름이 줄 이름 */
  rowLabel?: string;
  value: V;
  options: readonly V[];
  nameOf: (v: V) => string;
  /** 선택지 아래 한 줄 설명(없으면 없음) */
  subOf?: (v: V) => string | undefined;
  onChange: (v: V) => void;
  disabled?: boolean;
  /** 한 화면 입력(FormScreen) 안에서는 목록 줄 대신 날짜·시각 줄과 같은 한 줄 칸(2026-12-30 S-19a) */
  line?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const key = (v: V) => String(v);
  const byKey = new Map(options.map((o) => [key(o), o]));
  return (
    <>
      {line ? (
        <div className="hg-dfield">
          <button
            type="button"
            className="hg-dline"
            aria-haspopup="dialog"
            aria-label={`${rowLabel ?? label}, ${nameOf(value)}`}
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            <span className="hg-dline__main">
              <span className="hg-dline__text">{nameOf(value)}</span>
            </span>
            <Icon name="chevron-right" size={16} />
          </button>
        </div>
      ) : (
        <ListRow
          label={rowLabel ?? nameOf(value)}
          value={rowLabel ? nameOf(value) : undefined}
          soft
          onClick={disabled ? undefined : () => setOpen(true)}
        />
      )}
      {open && (
        <BottomSheet title={label} onClose={() => setOpen(false)}>
          <ChoiceCards<string>
            label={label}
            value={key(value)}
            onChange={(k) => {
              const v = byKey.get(k);
              if (v !== undefined && v !== value) onChange(v);
            }}
            onPick={() => setOpen(false)}
            options={options.map((o) => ({ value: key(o), label: nameOf(o), sub: subOf?.(o) }))}
          />
        </BottomSheet>
      )}
    </>
  );
}
