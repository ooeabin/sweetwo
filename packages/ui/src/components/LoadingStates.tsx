import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { QuestionLayout, type ChapterProgress } from './QuestionLayout';
import { Sentences } from './Sentences';

// 로딩 상태(docs/design/components/Skeleton.md, 2026-11-04: 뼈대, 처리 중).
// 0.3초 안에 오면 뼈대를 보여 주지 않음(13 공통 상태 5번).

/** ms가 지나면 true(그 전엔 뼈대를 그리지 않아 깜빡임이 없음) */
export function useDelayed(ms = 300) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return on;
}

/**
 * 화면을 지우지 않는 로딩(2026-12-08 사용자 결정, 13 공통 상태 5번): 다음 화면 데이터를 받는 동안
 * 보던 화면을 그대로 두고 맨 위 2px 막대만 보여 준다(화면 전체를 막는 로딩 원은 없다).
 * 0.15초 안에 끝나는 이동에는 그리지 않는다(깜빡임). 막대는 그림이라 뜻은 화면 읽기용 글자로도 전한다.
 */
export function TopLoading({ label }: { label: string }) {
  const show = useDelayed(150);
  if (!show) return null;
  return (
    <div className="hg-toploading" role="status">
      <span className="hg-sr">{label}</span>
    </div>
  );
}

/**
 * 뼈대를 얼마나 보일지(2026-12-08 사용자 결정 ‘0.2초 지연 + 0.4초 최소’, 13 공통 상태 5번):
 * 한 번 그린 뼈대는 **0.4초는 유지한다**. 데이터가 0.15초 만에 와도 떴다 사라지지 않아 깜빡이지 않는다.
 * 0.2초 안에 오면 아예 안 보이는 것은 CSS가 맡는다(`hg-skel`이 0.2초 뒤에 천천히 나타남).
 *
 * 받아 둔 게 있어 처음부터 그릴 일이 없으면(loading=false) 그대로 false다 — 공짜로 기다리지 않는다.
 */
export function useSkeletonHold(loading: boolean, min = 400) {
  const [hold, setHold] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (loading) {
      if (!hold) since.current = Date.now();
      setHold(true);
      return;
    }
    if (!hold) return;
    const left = since.current + min - Date.now();
    if (left <= 0) {
      setHold(false);
      return;
    }
    const t = setTimeout(() => setHold(false), left);
    return () => clearTimeout(t);
  }, [loading, hold, min]);
  // 켜질 때는 미루지 않는다(`loading ||`): 상태는 그린 다음에 바뀌어서, 한 번 그리는 사이에
  // ‘불러오는 중이 아닌데 데이터도 없는’ 틈이 생기면 화면이 엉뚱한 곳으로 튕길 수 있다
  return loading || hold;
}

/** 회색 뼈대 한 조각 */
export function Skel({
  w,
  h = 16,
  round,
  style,
}: {
  w?: number | string;
  h?: number | string;
  round?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      className="hg-skel"
      aria-hidden="true"
      style={{
        width: w,
        height: h,
        borderRadius: round ? 'var(--radius-full)' : undefined,
        ...style,
      }}
    />
  );
}

/** 목록 줄 뼈대(이름 + 오른쪽 값). 설정·상세 화면 카드 안 */
export function SkelRows({ rows }: { rows: [number, number?][] }) {
  return (
    <div className="hg-skelcard" aria-hidden="true">
      {rows.map(([l, v], i) => (
        <div key={i} className="hg-skelcard__row">
          <Skel w={l} />
          {v ? <Skel w={v} /> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * 질문 화면 불러오는 중(D): 제목·도움말은 바로(정해진 문구), 입력 칸과 아래 버튼만 뼈대.
 * 제목이 데이터에 따라 바뀌면 title을 비우면 제목도 뼈대.
 */
/** 기록이 있을 때만 뒤로(react-router가 history.state.idx에 기록 자리를 넣어 둔다) */
const backIfPossible = () => {
  const st: unknown = typeof window === 'undefined' ? null : window.history.state;
  const idx =
    st && typeof st === 'object' && 'idx' in st && typeof st.idx === 'number' ? st.idx : 0;
  if (idx > 0) window.history.back();
};

export function QuestionSkeleton({
  title,
  help,
  onBack,
  chapter,
  fields = 1,
  instant = false,
}: {
  title?: ReactNode;
  help?: ReactNode;
  /** 없으면 이전 화면으로, null이면 뒤로 버튼 없음(흐름의 첫 화면) */
  onBack?: (() => void) | null;
  /** 온보딩·합류 진행 막대(2026-11-06): 불러오는 동안에도 같은 자리에 */
  chapter?: ChapterProgress;
  /** 입력 칸 뼈대 수 */
  fields?: number;
  /**
   * 기다리지 않고 바로 그리기(2026-12-11 사용자 제보 “약관 넘어갈 때 여전히 비는 시간이 조금 있는데”).
   * 0.3초 지연은 금방 끝나는 이동에서 뼈대가 번쩍이지 않게 하는 것이라, **절대 금방 끝나지 않는 길**
   * (소셜 로그인에서 돌아와 토큰을 바꾸고 내 정보를 받는 A-01 콜백)에서는 그 지연이 빈 화면이 된다
   */
  instant?: boolean;
}) {
  const delayed = useDelayed();
  const show = instant || delayed;
  return (
    <QuestionLayout
      title={title ?? (show ? <Skel w="70%" h={28} /> : <span aria-hidden="true">&nbsp;</span>)}
      help={help}
      chapter={chapter}
      // 뒤로 갈 곳을 모르면 이전 화면으로(2026-12-09 ‹ 점검: 기록이 없으면 아무 데도 가지 않는다 —
      // 알림·딥링크로 바로 연 화면에서 그냥 뒤로 가면 브라우저는 빈 화면, 웹뷰는 앱이 닫혔다.
      // 뼈대는 잠깐이고, 화면이 다 그려지면 그 화면의 ‹(useBackOr)가 제자리로 보낸다)
      onBack={onBack === null ? undefined : (onBack ?? backIfPossible)}
    >
      <div className="hg-stack hg-skelq" aria-busy="true" style={{ gap: 'var(--space-3)' }}>
        {show &&
          Array.from({ length: fields }, (_, i) => (
            <Skel key={i} h={56} w={i === fields - 1 && fields > 1 ? '60%' : '100%'} />
          ))}
      </div>
      {show && <Skel h={56} style={{ marginTop: 'auto' }} />}
    </QuestionLayout>
  );
}

/**
 * 끝을 모르는 처리 중 막대(BusyBar, 2026-12-14 사용자 결정 S-18, docs/design/components/BusyBar.md).
 * 8px `bar-track` 바탕 안에서 중립 `ink-2` 조각이 왼쪽 → 오른쪽으로 계속 흐름(오렌지 아님, PeriodBar 중립 규칙과 같음).
 * ‘동작 줄이기’면 멈춘 막대. 막대는 그림이라 뜻은 `label`(화면 읽기 이름)로도 전함
 */
export function BusyBar({ label }: { label: string }) {
  return <div className="hg-busybar" role="progressbar" aria-label={label} />;
}

/**
 * 처리 중(E): 가운데 그림 자리(또는 처리 중 막대) + 한 문장 + 보조. 오래 걸리는 일(파일 만들기, 연결 처리)에만.
 * 그림이 생기기 전에는 회색 원 안 아이콘.
 */
export function ProcessingState({
  icon,
  art,
  bar,
  title,
  sub,
}: {
  icon?: IconName;
  /** 3D 그림(있으면 아이콘 대신) */
  art?: ReactNode;
  /** 그림 자리 대신 처리 중 막대(BusyBar). 값은 막대의 화면 읽기 이름(2026-12-14 S-18) */
  bar?: string;
  title: string;
  sub?: string;
}) {
  return (
    <div className="hg-busy" role="status" aria-live="polite">
      {bar ? (
        <BusyBar label={bar} />
      ) : (
        <span className="hg-busy__art" aria-hidden="true">
          {art ?? (icon ? <Icon name={icon} size={24} /> : null)}
        </span>
      )}
      {/* 가운데 정렬 안내는 문장마다 새 줄(2026-12-02 사용자 결정, Sentences.md) */}
      <p className="hg-busy__title">
        <Sentences>{title}</Sentences>
      </p>
      {sub && (
        <p className="hg-busy__sub">
          <Sentences>{sub}</Sentences>
        </p>
      )}
    </div>
  );
}
