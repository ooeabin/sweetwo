import { addQuickAmount } from '@sweetwo/core';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Chip } from './Chip';
import { Icon } from './Icon';
import { Illustration, type IllustrationName } from './Illustration';
import { PageHeader } from './PageHeader';
import { AmountInput, type SecondAmount } from './question/AmountInput';
import { useTouch } from './question/useNarrow';
import { StickyBar } from './StickyBar';

// 한 화면 입력 틀(docs/design/components/FormScreen.md, 2026-11-23). 온보딩 밖에서 쓰는 단계형(진행 막대 + 한 화면 한 질문) 입력을
// 한 화면으로 바꾼 틀: 머리(‹ + 가운데 제목) → 맨 위 요약 문장(고르는 대로 바뀜) → 질문 섹션들 → 접힌 선택 줄 → 아래 고정 주 버튼.
// 온보딩(O-xx)·파트너 합류(P-xx)의 단계형은 QuestionLayout 그대로.
export function FormScreen({
  title,
  backLabel = '뒤로',
  backTo,
  onBack,
  hero,
  step,
  later,
  children,
  primary,
  action,
  onSubmit,
}: {
  /** 머리 가운데 제목(“저축·투자 추가”) */
  title: string;
  backLabel?: string;
  /** 넓은 창 머리의 돌아갈 화면 이름 */
  backTo?: string;
  onBack: () => void;
  /** 맨 위 요약 문장. FormHero로 만든 것 */
  hero?: ReactNode;
  /** 스테퍼(2026-11-24): “1/3” 글자 + 앞에서 답한 줄. 뒤 질문이 앞 답에 달렸거나 확인·동의 단계라 한 화면으로 못 합칠 때만 */
  step?: { index: number; total: number; label?: string; done?: StepDone[] };
  /** 건너뛰기 같은 조용한 글자 버튼(주 버튼 위). secondary면 보조 버튼 모양으로 주 버튼과 8px 띄움(S-12a ‘데이터 내보내기’, 2026-11-24) */
  later?: { label: string; onClick: () => void; loading?: boolean; secondary?: boolean };
  children: ReactNode;
  /**
   * 아래 고정 주 버튼. 2026-12-02부터 선택: 스테퍼 1단계처럼 고르면 바로 다음으로 넘어가는 단계는
   * 확정 버튼이 필요 없어 바를 아예 그리지 않는다(비활성 버튼이 떠 있지 않게)
   */
  primary?: {
    label: string;
    disabled?: boolean;
    loading?: boolean;
    /** 되돌릴 수 없는 일(계정 삭제)은 빨간 버튼(2026-12-30) */
    variant?: 'primary' | 'danger';
  };
  /** 머리 오른쪽 버튼(추가 화면의 ✕ 그만두기, 2026-12-02). PageHeader action 자리 */
  action?: ReactNode;
  onSubmit: () => void;
}) {
  // Esc = 뒤로(시트·대화상자가 열려 있으면 그것만 닫음, QuestionLayout과 같음)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  return (
    <main className="hg-qmain hg-formmain">
      <form
        className="hg-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (primary && !primary.disabled && !primary.loading) onSubmit();
        }}
      >
        <PageHeader
          title={title}
          backLabel={backLabel}
          backTo={backTo}
          onBack={onBack}
          action={action}
        />
        {step && <FormStepHead {...step} />}
        {hero}
        {children}
        {primary && (
          <StickyBar pair={!!later?.secondary}>
            {later && later.secondary && (
              <Button
                type="button"
                variant="secondary"
                block
                disabled={later.loading || primary.loading}
                onClick={later.onClick}
              >
                {later.label}
              </Button>
            )}
            {later && !later.secondary && (
              <button
                type="button"
                className="hg-btn hg-btn--link hg-btn--quiet"
                disabled={later.loading || primary.loading}
                onClick={later.onClick}
              >
                {later.label}
              </button>
            )}
            <Button
              type="submit"
              variant={primary.variant ?? 'primary'}
              block
              disabled={primary.disabled}
              loading={primary.loading}
            >
              {primary.label}
            </Button>
          </StickyBar>
        )}
      </form>
    </main>
  );
}

/** 앞에서 답한 줄(스테퍼): 질문 이름 + 답. onClick이 있으면 그 단계로 돌아가는 줄 */
export interface StepDone {
  label: string;
  value: string;
  /**
   * 값(항목 이름) 바로 앞 작은 그림 20px(2026-12-16 사용자 결정 “추가 상세 화면에서도 항목 이름 앞에
   * 이모지 넣어줘”). W-01 영수증 줄과 같은 칩 그림이라 고른 것이 한눈에 이어진다. 없으면 자리도 없음
   */
  art?: IllustrationName;
  onClick?: () => void;
}

/**
 * 단계 글자 “1/2”(13px slate, 화면 읽기 “2단계 중 1단계”).
 * 2026-12-29 사용자 결정 ‘추가 화면 단계 표시’(W-11·W-01e): 머리 아래 따로 두던 줄을 없애고 **질문 줄 오른쪽**
 * (`FormSection aside`)에 둔다 — 질문 하나뿐인 단계라 단계 글자가 제 줄을 차지할 까닭이 없다.
 * 머리 아래 줄(`FormStepHead`)은 앞 답이 쌓이는 스테퍼(S-12a·c)와 F-03에서 그대로 쓴다
 */
export function FormStep({
  index,
  total,
  label,
  as: Tag = 'span',
}: {
  index: number;
  total: number;
  label?: string;
  /** 머리 아래 제 줄이면 `p`, 질문 줄 오른쪽(aside)이면 `span`(기본) */
  as?: 'p' | 'span';
}) {
  return (
    <Tag className="hg-form__step" aria-label={label ?? `${total}단계 중 ${index}단계`}>
      {index}/{total}
    </Tag>
  );
}

/** 스테퍼 머리: “1/3” + 앞에서 답한 줄들(위에 쌓임). 진행 막대는 없음(온보딩·합류만 막대) */
export function FormStepHead({
  index,
  total,
  label,
  done,
}: {
  index: number;
  total: number;
  label?: string;
  done?: StepDone[];
}) {
  return (
    <div className="hg-form__stephead">
      <FormStep index={index} total={total} label={label} as="p" />
      {done && done.length > 0 && (
        <ul className="hg-form__done">
          {done.map((x) => (
            <li key={x.label} className="hg-form__donerow">
              {x.onClick ? (
                <button type="button" className="hg-form__donebtn" onClick={x.onClick}>
                  <span className="hg-form__donename">{x.label}</span>
                  <span className="hg-form__doneval">
                    {x.art && <Illustration name={x.art} className="hg-form__doneart" />}
                    {x.value}
                  </span>
                </button>
              ) : (
                <>
                  <span className="hg-form__donename">{x.label}</span>
                  <span className="hg-form__doneval">
                    {x.art && <Illustration name={x.art} className="hg-form__doneart" />}
                    {x.value}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 요약 문장 조각: ink 글자(기본) 또는 고른 금액(accent, `accent-app-text`) */
export interface HeroPart {
  text: string;
  tone?: 'ink' | 'accent';
}

/**
 * 맨 위 요약 문장(22px 700). lines = 줄마다 조각들(이름 자리 ink, 금액 자리만 accent). 고를 때마다 바뀌어 화면 읽기가 읽음(aria-live).
 * 줄 사이는 `<br>` 없이 블록 줄 + 공백 글자로 나눠 화면 읽기가 한 문장으로 읽음
 */
/**
 * 질문 섹션 제목 자리에 들어가는 한 문장(2026-12-16 사용자 결정 “매달 얼마씩? 제거하고 그 자리에
 * ~을 매달 얼마씩 모을까요? 들어가게 하자 지금 말이 겹침”): 큰 히어로 문장을 없애고 같은 글을
 * 질문 줄로 내렸다. 줄을 나누지 않고 한 줄로 잇고, 금액은 히어로와 같은 강조 색
 */
export function FormQuestion({
  lines,
  art,
  lead = false,
}: {
  lines: HeroPart[][];
  art?: ReactNode;
  /**
   * 첫 줄은 앞 단계에서 고른 항목 이름(작게 회색 `hg-form__qlead`, 15 `slate`), 그 아래 줄이 큰 질문
   * (2026-12-29 사용자 결정 ‘추가 화면 2단계’: 이름은 이름표처럼 조용히, 묻는 말이 주인공). 그림은 이름 앞
   */
  lead?: boolean;
}) {
  return (
    <span className={lead ? 'hg-form__qbig hg-form__qbig--lead' : 'hg-form__qbig'}>
      {lines.map((line, i) => (
        // 2026-12-16 사용자 결정 “기존에 있던 형태대로 두 줄 나열”: 히어로처럼 줄을 나눠 쌓는다.
        // 그림은 첫 줄 앞에만. 줄 사이 공백은 화면에는 안 보이고(줄마다 블록) 화면 읽기에서만 띄어 읽힌다
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className={lead && i === 0 ? 'hg-form__qline hg-form__qlead' : 'hg-form__qline'}>
            {i === 0 && art}
            {line.map((p, j) => (
              <Fragment key={j}>
                {p.tone === 'accent' ? <span className="hg-form__val">{p.text}</span> : p.text}
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

export function FormHero({ lines }: { lines: HeroPart[][] }) {
  return (
    <h2 className="hg-form__hero" aria-live="polite">
      {lines.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="hg-form__heroline">
            {line.map((p, j) => (
              <Fragment key={j}>
                {p.tone === 'accent' ? <span className="hg-form__val">{p.text}</span> : p.text}
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </h2>
  );
}

/**
 * 질문 섹션: 질문 제목(15px 700) + 오른쪽 보조 글자(slate) + 칩 묶음이나 입력.
 * 제목이 없으면 질문 줄 없이 입력만(칸 하나만 고치는 화면 S-11a·b, 칸 위 이름표가 이름 역할, 2026-12-30)
 */
export function FormSection({
  title,
  aside,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="hg-form__sec">
      {(title || aside) && (
        <div className="hg-form__q">
          {title && <h3 className="hg-form__qtitle">{title}</h3>}
          {aside && <span className="hg-form__aside">{aside}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** 선택 항목 묶음: 회색 구분 띠 아래 접힌 줄들(FormFold) */
export function FormFolds({ children }: { children: ReactNode }) {
  return <div className="hg-form__folds">{children}</div>;
}

/** 접힌 줄: 이름 + 오른쪽 값 또는 “정하기 ›”. 누르면 기존 휠·금액 시트를 엶 */
export function FormFold({
  label,
  value,
  placeholder = '정하기',
  onClick,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="hg-form__fold"
      aria-haspopup="dialog"
      aria-label={`${label}, ${value ?? placeholder}`}
      onClick={onClick}
    >
      <span className="hg-form__foldlabel">{label}</span>
      <span className={value ? 'hg-form__foldval is-set' : 'hg-form__foldval'}>
        {value ?? placeholder}
        <Icon name="chevron-right" size={16} />
      </span>
    </button>
  );
}

/**
 * 금액 입력(질문 섹션 안). 좁은 창은 칸을 누르면 기존 키패드가 아래 시트로 올라옴(화면 안에 키패드를 두면 요약 문장과 주 버튼을 가려서),
 * 넓은 창은 칸에 바로 입력(AmountInput embedded). 빠른 칩은 두 경우 모두 칸 아래.
 * 첫 숫자가 미리 채운 값을 덮어쓰고 999억 상한 흔들림은 AmountInput 규칙 그대로(시트 안 AmountInput).
 */
export function FormAmount({
  label,
  value,
  onChange,
  quick,
  quickSet = false,
  allowZero = true,
  error,
  invalid,
  sheetTitle,
  closeLabel = '닫기',
  confirmLabel = '확인',
  below,
  second,
  showLabel,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  /** 두 번째 금액 칸(2026-12-07 ADR 0013 ‘같이’ 줄 사람별 금액, W-01d). AmountInput second 그대로 넘김 */
  second?: SecondAmount;
  /** 첫 칸 위에도 이름을 보임(두 칸일 때 둘 다 닉네임) */
  showLabel?: boolean;
  quick?: readonly { label: string; value: number }[];
  /** 칩이 더하기 대신 그 금액으로 바꾸기(W-11b ‘10만 원’). 기본은 지금 값에 더하기(+100만, 2026-11-24 S-11c 버그: 늘 바꾸기로 동작했음) */
  quickSet?: boolean;
  allowZero?: boolean;
  /** 칸 아래 읽기 자리에 대신 보일 빨간 안내(2026-12-03 ‘공통 인풋 규칙’, AmountInput error) */
  error?: string;
  invalid?: boolean;
  /** 키패드 시트 제목 */
  sheetTitle: string;
  closeLabel?: string;
  confirmLabel?: string;
  /** 칸 아래 안내·오류 */
  below?: ReactNode;
}) {
  // 2026-12-02 사용자 제보: 마우스로 쓰는 화면에서 금액 칸을 누르면 시트가 떴는데, 2026-12-01부터
  // 앱 키패드는 터치 전용이라(useTouch) 그 시트 안에 키패드가 아예 없었다. 시트로 가를 기준도
  // 창 너비가 아니라 입력 방식: 터치면 시트 + 앱 키패드, 마우스면 칸에 바로 침(inputMode numeric)
  const narrow = useTouch();
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState<number | null>(value);
  const [temp2, setTemp2] = useState<number | null>(second?.value ?? null);
  if (!narrow)
    return (
      <>
        <AmountInput
          label={label}
          value={value}
          onChange={onChange}
          quick={quick}
          quickSet={quickSet}
          error={error}
          allowZero={allowZero}
          second={second}
          showLabel={showLabel}
          embedded
        />
        {below && <div className="hg-form__below">{below}</div>}
      </>
    );
  // 두 칸(‘같이’ 줄)일 때 접힌 버튼은 둘의 합(줄 총액)을 보임
  const shown = second ? (value ?? 0) + (second.value ?? 0) : value;
  return (
    <div className="hg-amountin">
      <button
        type="button"
        className={`hg-amount hg-form__amountbtn${invalid ? ' is-error' : ''}`}
        aria-haspopup="dialog"
        aria-label={`${label}, ${shown === null ? '비어 있음' : `${shown.toLocaleString('ko-KR')}원`}`}
        onClick={() => {
          setTemp(value);
          setTemp2(second?.value ?? null);
          setOpen(true);
        }}
      >
        <span className={`hg-amount__value${shown === null ? ' is-empty' : ''}`}>
          {shown === null ? '0' : shown.toLocaleString('ko-KR')}
        </span>
        <span className="hg-amount__unit">원</span>
      </button>
      {/* 2026-12-03 ‘공통 인풋 규칙’: 터치 화면은 칸이 시트를 여는 버튼이라 읽기 줄이 없다.
          고쳐야 할 게 있으면 칸 바로 아래(빠른 칩 위)에 같은 자리로 빨간 안내 한 줄 */}
      {error && <span className="hg-help is-error">{error}</span>}
      {quick && (
        <div className="hg-quick" role="group" aria-label={`${label} 빠른 금액`}>
          {quick.map((q) => (
            <Chip
              key={q.label}
              small
              aria-pressed={undefined}
              onClick={() => onChange(quickSet ? q.value : addQuickAmount(value, q.value))}
            >
              {q.label}
            </Chip>
          ))}
        </div>
      )}
      {below && <div className="hg-form__below">{below}</div>}
      {open && (
        <BottomSheet
          title={sheetTitle}
          closeLabel={closeLabel}
          onClose={() => setOpen(false)}
          actions={
            <Button
              variant="primary"
              block
              onClick={() => {
                onChange(temp);
                second?.onChange(temp2);
                setOpen(false);
              }}
            >
              {confirmLabel}
            </Button>
          }
        >
          <AmountInput
            label={label}
            value={temp}
            onChange={setTemp}
            error={error}
            allowZero={allowZero}
            showLabel={showLabel}
            second={second ? { ...second, value: temp2, onChange: setTemp2 } : undefined}
          />
        </BottomSheet>
      )}
    </div>
  );
}
