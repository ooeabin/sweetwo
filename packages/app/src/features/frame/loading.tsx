import { Skel, SkelRows, type AppTab } from '@sweetwo/ui';
import { useLocation } from 'react-router-dom';
import { MainFrame } from './frame';
import { LoadErrorCard } from './load-error';

/**
 * 뼈대 모양(docs/design/components/Skeleton.md). 2026-11-04 화면 모양별:
 * list = 설정·상세 하위(머리 + 줄 카드), home = 홈(숫자 자리 + 카드), cards = 그 밖.
 * 2026-11-06 화면 제목 줄(page)이 따로 있는 화면의 본문만: rows = 줄 카드(자산·부채, 캘린더 목록),
 * tiles = 요약 카드 + 2열 타일, calendar = 달력 카드 + 줄 카드(Y-04)
 * 2026-12-08 뼈대 모양 점검 1차: paper = W-02 종이 체크리스트.
 * 2026-12-09 2차: networth = F-01 자산 관리(2026-12-22부터 칩 + 순자산 + 막대 + 자산·부채 폴더 타일),
 * form = W-10 저축·투자 상세처럼 ‹ 머리 + 금액 칸 + 접힌 줄인 화면.
 * 2026-12-22 3차: files = F-02 폴더 열기(합계 한 줄 + 파일 타일 그리드 + ‘+ 파일 추가’)
 */
export type SkelShape =
  | 'list'
  | 'home'
  | 'cards'
  | 'rows'
  | 'tiles'
  | 'calendar'
  | 'paper'
  | 'networth'
  | 'files'
  | 'form';

const card = (k: string) => (
  <div key={k} className="hg-card hg-stack" aria-hidden="true">
    <Skel h="var(--space-5)" w="40%" />
    <Skel h="var(--space-3)" />
    <Skel h="var(--space-3)" w="70%" />
  </div>
);

const rows = (
  <>
    <SkelRows rows={[[56, 72], [120], [72, 120]]} />
    <SkelRows
      rows={[
        [80, 96],
        [96, 80],
        [64, 72],
      ]}
    />
  </>
);

function shapeBody(s: SkelShape) {
  switch (s) {
    case 'list':
      return (
        <>
          <Skel h="var(--space-6)" w="40%" style={{ alignSelf: 'center' }} />
          {rows}
        </>
      );
    case 'rows':
      return rows;
    case 'home':
      // 2026-11-09 홈 허브 모양: 큰 상자(다음 월급날 + 막대) + 반 칸 타일 둘
      return (
        <div className="hg-hub" aria-hidden="true">
          <div className="hg-card hg-stack hg-hub__wide">
            <Skel w={120} />
            <Skel w={160} h={28} />
            <Skel h={10} round />
            <SkelRowsInline />
          </div>
          {['a', 'b'].map((k) => (
            <div key={k} className="hg-card hg-stack" style={{ minHeight: 164 }}>
              <Skel w="60%" h={18} />
              <Skel w="40%" />
            </div>
          ))}
        </div>
      );
    case 'tiles':
      return (
        <>
          <div className="hg-card hg-stack" aria-hidden="true">
            <Skel w="60%" />
            <Skel w={96} h="var(--space-3)" />
          </div>
          <div className="hg-goaltiles" aria-hidden="true">
            {['a', 'b', 'c', 'd'].map((k) => (
              <div key={k} className="hg-goaltile">
                <Skel h="auto" style={{ aspectRatio: '4 / 3', borderRadius: 0 }} />
                <div
                  className="hg-stack"
                  style={{ gap: 'var(--space-2)', padding: 'var(--space-3)' }}
                >
                  <Skel w="70%" />
                  <Skel w="40%" h="var(--space-3)" />
                </div>
              </div>
            ))}
          </div>
        </>
      );
    case 'paper':
      // W-02 이번 달 월급 체크(2026-12-04 종이 체크리스트, 2026-12-08 뼈대 모양 점검):
      // 날짜·금액·탭은 한 번, 확인 줄은 두 포스트잇에 종류별로 둔다.
      return (
        <div className="hg-page hg-w02page" aria-hidden="true">
          <div className="hg-w02summary">
            <Skel w={96} h={28} round />
            <Skel w={200} h={28} />
            <Skel w={160} h={18} />
          </div>
          {[
            [1, 2],
            [1, 2, 3],
          ].map((rows) => (
            <div key={rows.length} className="hg-skelpaper">
              <Skel w={80} h={18} />
              <div className="hg-checklist__list" style={{ marginTop: 'var(--space-4)' }}>
                {rows.map((key) => (
                  <div key={key} className="hg-skelpaper__row">
                    <Skel w={24} h={24} />
                    <Skel w="40%" />
                    <Skel w={88} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    case 'networth':
      // F-01 자산 관리(23 F-01, 2026-12-22 뼈대 모양 다시 맞춤): 실제 화면이 2026-12-21 ‘묶음 폴더 + 자산/부채 머리글’로
      // 바뀌었는데 뼈대는 예전 ‘종류 줄 목록 + 순위 줄’ 모양이라 내용이 들어올 때 화면이 통째로 바뀌어 보였다.
      // 지금 모양 그대로: 누구 것 칩 → 순자산(이름표 + 큰 금액 + 지난달 문장 + 막대) → 띠 →
      // 자산 머리글 + 폴더 타일(3열) + ‘+ 폴더 추가’ → 얇은 선 → 부채도 같게.
      // 칩·폴더·줄은 **실제 화면과 같은 클래스**(hg-whochips·hg-networth·hg-sides·hg-folders·hg-folder)라 자리가 튀지 않는다
      return (
        <>
          <div className="hg-form__chips hg-whochips" aria-hidden="true">
            {[64, 64, 48].map((w, i) => (
              <span key={i} className="hg-chip">
                <Skel w={w} h={18} />
              </span>
            ))}
          </div>
          <section className="hg-stack hg-networth" aria-hidden="true">
            <span className="hg-networth__label">
              <Skel w={48} h={18} />
            </span>
            <span className="hg-networth__value">
              <Skel w={200} h={36} />
            </span>
            <span className="hg-networth__delta">
              <Skel w={168} h={20} />
            </span>
            <div className="hg-mbars hg-mbars--skel">
              {[56, 64, 72, 80, 88, 96].map((h) => (
                <span key={h} className="hg-mbars__col">
                  <span className="hg-mbars__v" />
                  <i className="hg-skel" style={{ height: h }} />
                  <small>
                    <Skel w={24} h={12} />
                  </small>
                </span>
              ))}
            </div>
          </section>
          {/* 순자산 묶음 아래 굵은 띠(실제 화면의 Band와 같은 자리). 자산 ↔ 부채 사이 얇은 선은 hg-sides가 긋는다 */}
          <hr className="hg-band" aria-hidden="true" />
          <div className="hg-sides" aria-hidden="true">
            {[3, 1].map((n, side) => (
              <section key={side} className="hg-stack hg-side">
                <div className="hg-sechead">
                  <h2 className="hg-sechead__title">
                    <Skel w={32} h={20} />
                  </h2>
                  <span className="hg-sechead__count">
                    <Skel w={104} h={18} />
                  </span>
                </div>
                <div className="hg-folders">
                  {Array.from({ length: n }, (_, i) => (
                    <span key={i} className="hg-folder">
                      <span className="hg-folder__art">
                        <Skel w={60} h={60} />
                      </span>
                      <span className="hg-folder__text">
                        <Skel w={56} h={20} />
                        <Skel w={72} h={16} />
                      </span>
                    </span>
                  ))}
                  <span className="hg-addrow hg-folderadd">
                    <Skel w={44} h={44} />
                    <Skel w={64} h={18} />
                  </span>
                </div>
              </section>
            ))}
          </div>
        </>
      );
    case 'files':
      // F-02 폴더 열기(23 F-02, 2026-12-22): 합계 한 줄(왼쪽) + 정렬 글자 버튼(오른쪽) → 파일 타일 그리드(3열) +
      // ‘+ 파일 추가’ 칸. 실제 화면과 같은 클래스(hg-files·hg-file·hg-folderadd)라 자리가 튀지 않는다
      return (
        <>
          {/* 머리(‹ + 폴더 이름 + ⋯)도 실제 화면과 같은 자리에 둔다(본문 스택의 첫 자식이라 화면 맨 위 0) */}
          <header className="hg-pagehead" aria-hidden="true">
            <span className="hg-iconbtn hg-iconbtn--ghost hg-pagehead__icon hg-back">
              <Skel w={20} h={20} round />
            </span>
            <span className="hg-pagehead__text">
              <Skel w={96} h={24} />
            </span>
            <span className="hg-iconbtn hg-iconbtn--ghost">
              <Skel w={20} h={20} round />
            </span>
          </header>
          <div className="hg-row" style={{ justifyContent: 'space-between', minHeight: 32 }}>
            <Skel w={104} h={18} />
            <Skel w={72} h={18} />
          </div>
          <div className="hg-files" aria-hidden="true">
            {['a', 'b'].map((k) => (
              <span key={k} className="hg-file">
                <span className="hg-file__art">
                  <Skel w={56} h={56} />
                </span>
                <span className="hg-file__name">
                  <Skel w={56} h={20} />
                </span>
                <span className="hg-file__value">
                  <Skel w={72} h={16} />
                </span>
              </span>
            ))}
            <span className="hg-addrow hg-folderadd">
              <Skel w={44} h={44} />
              <Skel w={64} h={18} />
            </span>
          </div>
        </>
      );
    case 'form':
      // W-10 저축·투자 상세(20 W-10, 2026-12-09 뼈대 모양 점검 2차): ‹ 머리(가운데 제목 + ⋯)
      // → 질문 한 줄 + 금액 칸 + 빠른 칩 셋 → 접힌 줄 넷. 머리·칸·줄 모두 실제 화면과 같은 클래스라
      // 내용이 들어와도 칸이 그대로 있고, 아래 띠(hg-form__folds::before)까지 자리가 같다.
      // 머리는 **본문 스택의 첫 자식**이어야 화면 맨 위 0에 붙는다(bundle.css 머리 규칙, 아래 SkelBody가 감싸는 스택이 그 자리)
      return (
        <>
          <header className="hg-pagehead" aria-hidden="true">
            <span className="hg-iconbtn hg-iconbtn--ghost hg-pagehead__icon hg-back">
              <Skel w={20} h={20} round />
            </span>
            <span className="hg-pagehead__text">
              <Skel w={120} h={24} />
            </span>
            <span className="hg-iconbtn hg-iconbtn--ghost">
              <Skel w={20} h={20} round />
            </span>
          </header>
          <div className="hg-page hg-page--w10" aria-hidden="true">
            <div className="hg-form hg-form--inline">
              <section className="hg-form__sec">
                <div className="hg-form__q">
                  <Skel w={88} h={22} />
                </div>
                <div className="hg-amountin">
                  <span className="hg-amount">
                    <Skel w={160} h={36} />
                  </span>
                  <div className="hg-quick">
                    {['a', 'b', 'c'].map((k) => (
                      <Skel key={k} h={40} />
                    ))}
                  </div>
                </div>
              </section>
              <div className="hg-form__folds">
                {['a', 'b', 'c', 'd'].map((k) => (
                  <div key={k} className="hg-form__fold">
                    <Skel w={72} h={22} />
                    <Skel w={96} h={22} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      );
    case 'calendar':
      return (
        <>
          <div className="hg-card hg-stack" aria-hidden="true">
            <Skel w="30%" h={18} />
            <Skel h={320} />
          </div>
          <SkelRows rows={[[120, 72], [96]]} />
        </>
      );
    default:
      return [card('a'), card('b')];
  }
}

/**
 * 본문 뼈대. 화면 제목 줄이나 탭은 그대로 두고 본문 자리에만 쓸 때.
 * 2026-12-08: 0.3초 기다렸다 그리던 것을 **바로 그리게** 바꿨다. 이 틀은 받아 둔 데이터가 없을 때만
 * 그려지므로(있으면 화면이 바로 나온다) 기다리는 동안 머리만 있는 **빈 틀**이 0.3초 보였고,
 * 빈 틀 → 뼈대 → 내용으로 상태가 세 번 바뀌어 화면 이동이 어색했다. 들어올 자리를 처음부터 잡아 준다
 */
export function SkelBody({ shape }: { shape: SkelShape }) {
  // form 모양은 이 스택이 실제 화면의 바깥 스택(hg-goaldetail) 자리라 머리가 첫 자식이 된다(화면 맨 위 0)
  return (
    // hg-skelpart: 뼈대는 누를 수 없다(실제 화면과 같은 클래스를 써서 줄·‘+ 추가’처럼 보이지만 자리표시다, 2026-12-09)
    <div
      className={shape === 'form' ? 'hg-stack hg-goaldetail hg-skelpart' : 'hg-stack hg-skelpart'}
      aria-busy="true"
    >
      {shapeBody(shape)}
    </div>
  );
}

/**
 * 못 받음(받아 둔 데이터도 없음, 13 공통 상태 7번): 한 번이라도 요청이 실패했으면(다시 시도하는 중이어도) 오류 카드를 먼저 보임.
 * 다시 시도가 성공하면 카드는 저절로 사라지고 화면이 나옴
 */
export const queryFailed = (q: {
  data: unknown;
  failureCount: number;
  errorUpdateCount: number;
  isFetching: boolean;
}) => !q.data && (q.failureCount > 0 || (q.errorUpdateCount > 0 && !q.isFetching));

/**
 * 불러오는 중(19 예외, 13 공통 상태 5번): 실제 화면 모양 뼈대(2026-12-08부터 기다림 없이 바로).
 * failed면(7번, 2026-11-25 구역 7 CS-07) 같은 앱 틀 안 본문 자리에 “잠시 문제가 생겼어요” + ‘다시 시도’(onRetry).
 * 뼈대와 오류가 같은 틀 한 벌이라 다시 시도해도 틀이 다시 만들어지지 않음(만들어지며 또 요청하는 되풀이 없음)
 */
export function LoadingFrame({
  current,
  sub,
  shape,
  tone,
  failed,
  onRetry,
}: {
  current: AppTab | null;
  /** 상세·설정 하위 화면(앱 머리 없이 ‹ 제목) */
  sub?: 'detail' | 'settings';
  shape?: SkelShape;
  /** 회색 바탕 화면(홈 말고도 W-02·W-01t, 2026-12-08 뼈대 모양 점검). 넘기지 않으면 홈만 회색 */
  tone?: 'alt';
  /** 못 받음(받아 둔 것도 없음): 뼈대 대신 오류 카드 */
  failed?: boolean;
  onRetry?: () => void;
}) {
  const s = shape ?? (sub ? 'list' : current === 'month' ? 'home' : 'cards');
  // 바탕은 실제 화면과 같아야 한다(2026-12-08): W-02는 흰 바탕에 버터 옐로 포스트잇, W-01t는 회색 바탕.
  // 달라지면 내용이 들어오는 순간 바탕색이 바뀌어 번쩍인다(2026-11-24 사용자 결정 ‘홈 빼고 흰 바탕’)
  const alt = tone ?? (!sub && current === 'month' ? 'alt' : undefined);
  return (
    <MainFrame
      current={current}
      sub={sub}
      tone={alt}
      columns={[
        failed && onRetry ? (
          <LoadErrorCard key="l" onRetry={onRetry} />
        ) : (
          <SkelBody key="l" shape={s} />
        ),
      ]}
    />
  );
}

/**
 * 화면 문(OnboardingGate)이 계정을 처음 받는 동안(13 공통 상태 5번, 2026-11-25 구역 7 CS-05): 빈 화면 대신 주소로 알 수 있는 화면 모양 뼈대.
 * 탭 첫 화면(홈·월급·자산 관리·캘린더)은 그 탭 모양, 그 밖은 상세 모양. 못 받으면(failed) 같은 틀에 오류 + 다시 시도
 */
/** W-10 저축·투자 상세(/salary/items/:id). 추가(/salary/items/new)와 그 아래 하위 화면은 뺀다 */
const SAVING_ITEM = /^\/salary\/items\/(?!new$)[^/]+$/;

export function RouteLoadingFrame({ failed, onRetry }: { failed?: boolean; onRetry?: () => void }) {
  const { pathname } = useLocation();
  const p = { failed, onRetry };
  if (pathname === '/') return <LoadingFrame current="month" {...p} />;
  // 월급 탭(2026-12-08 뼈대 모양 점검): W-02는 흰 바탕 위 버터 옐로 포스트잇 한 장, W-01t는 회색 바탕 위 템플릿 상자들,
  // 영수증(W-01, /salary/plan/:id)만 흰 바탕
  if (pathname === '/salary')
    return <LoadingFrame current="salary" shape="paper" tone="alt" {...p} />;
  if (pathname === '/salary/plan')
    return <LoadingFrame current="salary" shape="cards" tone="alt" {...p} />;
  if (pathname.startsWith('/salary/plan'))
    return <LoadingFrame current="salary" shape="cards" {...p} />;
  // 저축·투자 상세(W-10, 2026-12-09 뼈대 모양 점검 2차): ‹ 머리 + 금액 칸 + 접힌 줄. 추가(new)는 질문 흐름이라 뺀다
  if (SAVING_ITEM.test(pathname))
    return <LoadingFrame current="salary" sub="detail" shape="form" {...p} />;
  if (pathname === '/assets') return <LoadingFrame current="assets" shape="networth" {...p} />;
  if (pathname === '/calendar') return <LoadingFrame current="calendar" shape="calendar" {...p} />;
  return (
    <LoadingFrame
      current={null}
      sub={pathname.startsWith('/settings') ? 'settings' : 'detail'}
      {...p}
    />
  );
}

function SkelRowsInline() {
  return (
    <>
      <div className="hg-skelcard__row">
        <Skel w={100} />
        <Skel w={70} />
      </div>
      <div className="hg-skelcard__row">
        <Skel w={120} />
        <Skel w={60} />
      </div>
    </>
  );
}
