import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from './cx';

// 글자 입력 칸 + 라벨 + 도움말(docs/design/components/Input.md)
export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  help?: ReactNode;
  error?: ReactNode;
  /**
   * 오류가 있어도 늘 보이는 도움말(오류 줄 아래, 13 `stone`). help는 오류가 나면 오류로 바뀌지만 이것은 그대로
   * (S-11b “로그인 이메일은 바뀌지 않아요”, 2026-12-30)
   */
  note?: ReactNode;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, help, error, note, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helpId = `${inputId}-help`;
  const noteId = `${inputId}-note`;
  const describedBy =
    [help || error ? helpId : null, note ? noteId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="hg-field">
      <label className="hg-field__label" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        className={cx('hg-input', Boolean(error) && 'is-error', className)}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {(error || help) && (
        <span id={helpId} className={cx('hg-help', Boolean(error) && 'is-error')}>
          {error ?? help}
        </span>
      )}
      {note && (
        <span id={noteId} className="hg-help">
          {note}
        </span>
      )}
    </div>
  );
});

// 여러 줄 글자 칸(Input.md ‘여러 줄’, 2026-11-17): hg-input + hg-textarea.
// 크기 조절 손잡이는 없고(resize: none), 글이 늘면 높이가 따라 커진다. 최소·최대 높이는 CSS(.hg-textarea), 넘으면 안에서 스크롤.
export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: ReactNode;
  help?: ReactNode;
  /** 이름표를 화면 읽기에만(묶음 제목이 이미 이름일 때, S-19a 2026-12-30) */
  labelHidden?: boolean;
}

export function Textarea({
  label,
  help,
  labelHidden,
  className,
  id,
  onInput,
  value,
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const tid = id ?? autoId;
  const el = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const t = el.current;
    if (!t) return;
    t.style.height = 'auto';
    // border-box: 테두리 두께를 더함
    t.style.height = `${t.scrollHeight + (t.offsetHeight - t.clientHeight)}px`;
  }, []);
  useLayoutEffect(fit, [fit, value]);
  // 너비가 바뀌어 줄바꿈이 달라질 때
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [fit]);
  return (
    <div className="hg-field">
      <label className={labelHidden ? 'hg-sr' : 'hg-field__label'} htmlFor={tid}>
        {label}
      </label>
      <textarea
        ref={el}
        id={tid}
        className={cx('hg-input hg-textarea', className)}
        aria-describedby={help ? `${tid}-help` : undefined}
        value={value}
        onInput={(e) => {
          fit();
          onInput?.(e);
        }}
        {...rest}
      />
      {help && (
        <span id={`${tid}-help`} className="hg-help">
          {help}
        </span>
      )}
    </div>
  );
}
