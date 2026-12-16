import { addQuickAmount, MAX_WON, readWon } from '@sweetwo/core';
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { Chip } from '../Chip';
import { Icon } from '../Icon';
import { useTouch } from './useNarrow';

// Q3 금액 입력(docs/spec/12-question-pattern.md Q3, 디자인 AmountInput).
// 값은 정수 원(null = 빈 값). 좁은 창은 앱 숫자 키패드.
export interface AmountBand {
  label: string;
  value: number;
}

const digitsOnly = (s: string) => s.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
/** 직접 친 값: 소수점 뒤는 버림(“3500000.5” → 3,500,000, 2026-11-10 S2-18). 쉼표 등 숫자 아닌 것은 지움 */
const typedDigits = (s: string) => digitsOnly(s.split('.')[0] ?? '');
/** 입력 자리 수 한도: 직접 친(물리 키보드) 999억(11자리) 넘는 값은 한 자리까지만 받아 오류를 보여 주고 그 뒤는 멈춤(12자리).
 * 앱 키패드는 999억(MAX_WON)을 넘는 숫자를 아예 받지 않고 짧게 흔들림(2026-11-19) */
const MAX_DIGITS = 12;
const CAP_TEXT = '999억 원까지 넣을 수 있어요';

/** 붙여넣기 “320만”, “1억 2천만” 단위 환산. 해석 못 하면 null */
export function parseKoreanAmount(text: string): number | null {
  const t = text.replace(/[\s,원]/g, '');
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(?:(\d+)억)?(?:(\d+)천)?(?:(\d+)백)?(?:(\d+)만)?(\d+)?$/.exec(
    t.replace(/천만/, '천').replace(/백만/, '백'),
  );
  if (!m || !t) return null;
  const [, eok, cheon, baek, man, rest] = m;
  const v =
    Number(eok ?? 0) * 100_000_000 +
    Number(cheon ?? 0) * 10_000_000 +
    Number(baek ?? 0) * 1_000_000 +
    Number(man ?? 0) * 10_000 +
    Number(rest ?? 0);
  return v > 0 ? v : null;
}

/** 한 화면 두 번째 금액 칸(W-11c ‘이미 모은 금액’, 2026-11-09). 첫 칸과 같은 키패드를 씀 */
export interface SecondAmount {
  label: string;
  /** 이름 앞 작은 그림(2026-12-16 ‘같이’ 줄 금액 시트의 사람 사진) */
  labelArt?: ReactNode;
  value: number | null;
  onChange: (v: number | null) => void;
  allowZero?: boolean;
  /** 칸 아래 오류(목표 금액보다 큼 등). 있으면 만 원 읽기 대신 */
  error?: string;
}

/** 금액 칸 하나(큰 숫자 + 원 + 아래 만 원 읽기). 붙여넣기 단위 환산 */
function AmountBox({
  id,
  label,
  labelArt,
  showLabel,
  value,
  set,
  allowZero,
  narrow,
  placeholder,
  idle,
  shake,
  error: outerError,
  capHit,
  onBlocked,
  inputRef,
  onFocus,
}: {
  id: string;
  label: string;
  /**
   * 이름 앞 작은 그림(2026-12-16 사용자 결정 “여기 바텀모달에 이름 앞에도 프로필 사진 넣어줘”):
   * ‘같이’ 줄 금액 시트의 두 칸 이름 앞 사람 사진. 없으면 자리도 없음
   */
  labelArt?: ReactNode;
  /** 칸 위에 이름을 보임(두 번째 칸) */
  showLabel?: boolean;
  value: number | null;
  set: (v: number | null) => void;
  allowZero: boolean;
  narrow: boolean;
  placeholder: string;
  /** 키패드가 이 칸에 쓰지 않음(두 칸일 때 다른 칸이 활성): 밑줄을 옅게 */
  idle?: boolean;
  /** 키패드가 상한을 넘는 숫자를 막았을 때 짧게 흔들림(‘동작 줄이기’면 CSS가 없앰) */
  shake?: boolean;
  error?: string;
  /** 상한을 넘기려다 막힘(키패드·13째 자리): 칸 아래 안내(2026-11-24) */
  capHit?: boolean;
  onBlocked?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  onFocus?: () => void;
}) {
  const [pasteError, setPasteError] = useState<string>();
  // 칩·키패드로 값이 바뀌면 붙여넣기 오류는 지움
  useEffect(() => setPasteError(undefined), [value]);
  const over = value !== null && value > MAX_WON;
  const zero = value === 0 && !allowZero;
  const error =
    pasteError ?? (over || capHit ? CAP_TEXT : zero ? '0원보다 큰 금액을 넣어 주세요' : outerError);
  const put = (v: number | null) => {
    setPasteError(undefined);
    set(v);
  };
  return (
    <>
      <label htmlFor={id} className={showLabel ? 'hg-field__label' : 'hg-sr'}>
        {showLabel && labelArt}
        {label}
      </label>
      <div
        className={['hg-amount', idle && 'is-idle', error && 'is-error', shake && 'is-shake']
          .filter(Boolean)
          .join(' ')}
      >
        <input
          ref={inputRef}
          id={id}
          className="hg-amount__value"
          // 좁은 창은 앱 키패드를 쓰므로 OS 키보드만 숨긴다(물리 키보드 입력은 그대로)
          inputMode={narrow ? 'none' : 'numeric'}
          autoComplete="off"
          placeholder={placeholder}
          aria-invalid={!!error || undefined}
          aria-describedby={`${id}-read`}
          value={value === null ? '' : value.toLocaleString('ko-KR')}
          onFocus={onFocus}
          onChange={(e) => {
            const d = typedDigits(e.target.value);
            if (d.length > MAX_DIGITS) return onBlocked?.();
            put(d === '' ? null : Number(d));
          }}
          onPaste={(e) => {
            e.preventDefault();
            const v = parseKoreanAmount(e.clipboardData.getData('text'));
            if (v === null) setPasteError('숫자만 붙여넣을 수 있어요');
            else if (String(v).length > MAX_DIGITS) setPasteError(CAP_TEXT);
            else put(v);
          }}
        />
        <span className="hg-amount__unit">원</span>
      </div>
      <span
        id={`${id}-read`}
        className={error ? 'hg-help is-error' : 'hg-help'}
        aria-live="polite"
        role={outerError && error === outerError ? 'alert' : undefined}
      >
        {/* 2026-12-02: 값이 없으면 빈 글자(예전 공백 한 칸) — 한 화면 입력(FormScreen)에서 빈 줄이
            자리를 차지해 금액 칸과 빠른 칩 사이가 벌어졌음. 질문 화면은 CSS가 18px 자리를 그대로 잡음 */}
        {error ?? (value ? readWon(value) : '')}
      </span>
    </>
  );
}

export function AmountInput({
  label,
  value,
  onChange,
  quick,
  quickSet = false,
  bands,
  unsureLabel = '잘 모르겠어요',
  onBand,
  extra,
  second,
  labelArt,
  showLabel,
  error,
  placeholder = '0',
  allowZero = false,
  embedded = false,
  autoFocus,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  quick?: readonly { label: string; value: number }[];
  /** 빠른 칩이 더하기 대신 그 금액으로 바꾸기(W-11b ‘10만 원’, 2026-11-09). 지금 값과 같은 칩은 고른 표시 */
  quickSet?: boolean;
  /** ‘잘 모르겠어요’ 구간 칩. 고르면 onBand(중간값) */
  bands?: readonly AmountBand[];
  unsureLabel?: string;
  onBand?: (b: AmountBand) => void;
  /** ‘없어요’ 같은 0원 링크 */
  /** 빠른 금액·링크 바로 아래(키패드 위)에 둘 것(O-31 ‘매달 금액이 달라요’) */
  extra?: ReactNode;
  /**
   * 두 번째 금액 칸(W-11c ‘이미 모은 금액’, 2026-11-09 round 3): extra 아래, 키패드 위.
   * 키패드는 하나로 화면 아래에 두고 마지막으로 누른 칸에 씀. 칸이 생기면 그 칸이 활성
   */
  second?: SecondAmount;
  /**
   * 첫 칸 위에도 이름을 보임(2026-12-07 ADR 0013 ‘같이’ 줄 사람별 금액: 두 칸 모두 닉네임을 머리로).
   * 기본은 안 보임(W-11c ‘이미 모은 금액’은 둘째 칸만 이름을 보였음)
   */
/** 이름 앞 작은 그림(2026-12-16 ‘같이’ 줄 금액 시트의 사람 사진). showLabel일 때만 보임 */
  labelArt?: ReactNode;
  showLabel?: boolean;
  /**
   * 칸 아래 읽기(“20,000원”) 자리에 대신 보일 빨간 안내(2026-12-03 사용자 결정 ‘공통 인풋 규칙’):
   * “1만 원 단위로 넣어 주세요”처럼 고쳐야 할 게 있으면 읽기 줄을 쓰지 않고 그 자리에 안내를 띄운다.
   * 줄이 늘지 않아 칸 아래 글이 한 줄로 유지된다(예전에는 읽기 줄 + 안내 줄이 따로 쌓였음)
   */
  error?: string;
  placeholder?: string;
  allowZero?: boolean;
  /** 한 화면에 입력이 여럿일 때(O-31 ‘매달 금액이 달라요’, F-04): 좁은 창 앱 키패드 없이 기기 숫자 자판, 처음 포커스 없음 */
  embedded?: boolean;
  /** embedded여도 처음 포커스(O-31, 2026-11-10 S2-12: 기기 숫자 자판이 바로 올라옴). 기본은 embedded가 아니고 넓은 창일 때만 */
  autoFocus?: boolean;
}) {
  const id = useId();
  // 앱 키패드는 터치 기기에서만(2026-12-01 사용자 결정). 예전 기준은 창 너비 768이라
  // 태블릿은 터치인데 OS 키보드가 뜨고, 데스크톱에서 창만 줄여도 앱 키패드가 떴음
  const narrow = useTouch() && !embedded;
  const ref = useRef<HTMLInputElement>(null);
  const secondRef = useRef<HTMLInputElement>(null);
  const [showBands, setShowBands] = useState(false);
  // 키패드가 쓰는 칸: 0 = 첫 칸, 1 = 두 번째 칸
  const [active, setActive] = useState<0 | 1>(0);
  const hasSecond = !!second;
  /**
   * 좁은 창 앱 키패드는 만지는 곳을 따라감(2026-12-01 사용자 결정 A안, 기획서 12 Q3 7번).
   * 열면 바로 펼침(포커스는 주지 않음 — 커서가 깜빡이지 않게)은 그대로이고,
   * 금액 칸이 아닌 곳을 누르면(이름 칸·선택지는 물론 빈 곳도) 내려가 본문이 넓어진다. 금액 칸을 다시 누르면 올라옴.
   * 예전에는 좁은 창이면 늘 떠 있어 다른 것을 만질 때도 시트 아래를 계속 차지했음
   */
  const [padOpen, setPadOpen] = useState(true);

  useEffect(() => {
    if (autoFocus ?? (!narrow && !embedded)) ref.current?.focus();
  }, [narrow, embedded, autoFocus]);
  // 키패드 올리고 내리기. 금액 칸의 blur로는 못 본다(시트가 열리며 상자에 포커스를 주면 blur가 먼저 남)
  useEffect(() => {
    if (!narrow) return;
    const amount = (el: HTMLElement | null) => el === ref.current || el === secondRef.current;
    // 누른 곳으로 판단: 금액 칸이나 키 말고 아무 데나 누르면 내린다(버튼·선택지는 물론 빈 곳도).
    // pointerdown이 아니라 click(= pointerup까지 끝난 뒤)에서 내린다: pointerdown에서 키패드를 지우면
    // 누르는 도중에 시트가 짧아지며(바닥 기준이라) 버튼이 내려가 pointerup이 빗나가 눌리지 않았음
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (!el || el.closest('.hg-keypad') || amount(el)) return;
      setPadOpen(false);
    };
    // 키보드로 금액 칸에 와도 올라오게(누르기 말고 포커스로 오는 길)
    const onFocusIn = (e: FocusEvent) => {
      if (amount(e.target instanceof HTMLElement ? e.target : null)) setPadOpen(true);
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [narrow]);
  // 두 번째 칸이 생기면 그 칸으로, 없어지면 첫 칸으로
  const prevSecond = useRef(hasSecond);
  useEffect(() => {
    if (hasSecond && !prevSecond.current) {
      setActive(1);
      if (!narrow) secondRef.current?.focus();
    }
    if (!hasSecond) setActive(0);
    prevSecond.current = hasSecond;
  }, [hasSecond, narrow]);

  // 처음 연 상태에 미리 채워진 값(W-02a 계획 금액 등): 키패드 첫 숫자는 바꿔 쓰고, 지우기가 먼저면 끝자리를 지움(2026-11-19).
  // 한 번이라도 손대면(키패드, 직접 입력, 칩) 그 뒤로는 끝에 붙음
  const fresh = useRef<[boolean, boolean]>([value !== null, second?.value != null]);
  const [shaking, setShaking] = useState(false);
  const shakeTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(shakeTimer.current), []);
  // 상한을 넘기려 하면 흔들림 + 칸 아래 안내(2026-11-24). 다음에 값이 바뀌거나 3초 뒤 사라짐
  const [capHit, setCapHit] = useState(false);
  const capTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(capTimer.current), []);
  useEffect(() => setCapHit(false), [value, second?.value]);
  const shake = () => {
    setCapHit(true);
    window.clearTimeout(capTimer.current);
    capTimer.current = window.setTimeout(() => setCapHit(false), 3000);
    setShaking(false);
    window.requestAnimationFrame(() => setShaking(true));
    window.clearTimeout(shakeTimer.current);
    shakeTimer.current = window.setTimeout(() => setShaking(false), 400);
  };
  const touch = (i: 0 | 1) => {
    fresh.current[i] = false;
  };
  const set = (v: number | null) => {
    touch(0);
    onChange(v);
  };
  const target =
    active === 1 && second
      ? {
          value: second.value,
          set: (v: number | null) => {
            touch(1);
            second.onChange(v);
          },
        }
      : { value, set };
  // 키패드: 누른 숫자는 끝에 붙음(미리 채운 값의 첫 숫자는 바꿔 씀). 빈 값에서 0, 00은 무시(맨 앞 0 지움).
  // 999억을 넘는 숫자는 받지 않고 흔들림
  const append = (d: string) => {
    const base = fresh.current[active] ? '' : `${target.value ?? ''}`;
    const str = digitsOnly(`${base}${d}`);
    const n = Number(str);
    if (str.length > MAX_DIGITS || n > MAX_WON) return shake();
    if (target.value === null && n === 0) return;
    target.set(n);
  };

  return (
    <div className="hg-amountin">
      <AmountBox
        id={id}
        label={label}
        labelArt={labelArt}
        showLabel={showLabel}
        value={value}
        set={set}
        allowZero={allowZero}
        narrow={narrow}
        placeholder={placeholder}
        idle={hasSecond && active !== 0}
        shake={shaking && active === 0}
        capHit={capHit && active === 0}
        onBlocked={shake}
        inputRef={ref}
        onFocus={() => setActive(0)}
        error={error}
      />
      {quick && (
        // 2026-12-02: 묶음 이름을 줌(마우스로 쓰는 화면이 이 인라인 쪽을 쓰는데 이름이 없어
        // 화면 읽기에서 칩이 어디에 속한 건지 알 수 없었음). 이름에 칸 이름을 넣지 않는다 —
        // 넣으면 칸 이름으로 찾을 때 칸과 묶음이 둘 다 잡힘(칩은 칸 바로 아래라 ‘빠른 금액’으로 충분)
        <div className="hg-quick" role="group" aria-label="빠른 금액">
          {quick.map((q) => (
            <Chip
              key={q.label}
              small
              aria-pressed={undefined}
              onClick={() => set(quickSet ? q.value : addQuickAmount(value, q.value))}
            >
              {q.label}
            </Chip>
          ))}
        </div>
      )}
      {bands && (
        <div className="hg-amountin__links">
          <button
            type="button"
            className="hg-btn hg-btn--link"
            aria-expanded={showBands}
            onClick={() => setShowBands(!showBands)}
          >
            {unsureLabel}
          </button>
          {showBands && (
            <div className="hg-quick" role="group" aria-label={unsureLabel}>
              {bands.map((b) => (
                <Chip key={b.label} small onClick={() => onBand?.(b)}>
                  {b.label}
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}
      {extra}
      {second && (
        <AmountBox
          id={`${id}-2`}
          label={second.label}
          labelArt={second.labelArt}
          showLabel
          value={second.value}
          set={(v) => {
            touch(1);
            second.onChange(v);
          }}
          allowZero={!!second.allowZero}
          narrow={narrow}
          placeholder={placeholder}
          idle={active !== 1}
          shake={shaking && active === 1}
          capHit={capHit && active === 1}
          onBlocked={shake}
          error={second.error}
          inputRef={secondRef}
          onFocus={() => setActive(1)}
        />
      )}
      {narrow && padOpen && (
        // 키를 눌러도 금액 칸의 포커스를 뺏지 않음(pointerdown 기본 동작 막기): 눌렀다고 키패드가 내려가지 않게
        <div className="hg-keypad" aria-label="숫자 키패드" onPointerDown={(e) => e.preventDefault()}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0'].map((k) => (
            <button key={k} type="button" className="hg-key" onClick={() => append(k)}>
              {k}
            </button>
          ))}
          <button
            type="button"
            className="hg-key hg-key--fn"
            aria-label="한 글자 지우기"
            onClick={() => {
              const s = String(target.value ?? '').slice(0, -1);
              target.set(s === '' ? null : Number(s));
            }}
          >
            <Icon name="delete" size={24} />
          </button>
        </div>
      )}
    </div>
  );
}
