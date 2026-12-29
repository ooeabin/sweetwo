import { Fragment, type ReactNode } from 'react';
import { cx } from './cx';
import { PlusIcon } from './AddText';

// W-01 월급 계획 템플릿 틀(docs/design/components/PlanSummary.md, 2026-11-19 사용자 확정 시안).
// 회색 바탕(PlanStage) 위 둥근 흰 카드 셋: 요약(PlanSummary) + 묶음 카드(PlanCard, 저축·투자 / 지출).
// 숫자·문구·퍼센트·금액 가리기·공개 범위는 쓰는 쪽이 줌. 줄은 ReceiptRows(ReceiptCard.tsx).

/** 카드들을 세로로 쌓는 틀(카드 사이 12px, 최대 480px 가운데). 바탕 회색은 화면 틀 tone="alt"가 줌 */
export function PlanStage({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className="hg-planstage" aria-label={label}>
      {children}
    </section>
  );
}

/** 도넛 조각·범례 점 종류: 저축·투자 chart-save, 지출 chart-spend(그래프 전용 초록, 2026-11-26), 미계획 bar-track */
export type PlanPartKind = 'saving' | 'spend' | 'free';

/**
 * 요약 도넛(2026-11-26 사용자 결정 ‘W-01 도넛 그린 L1 + 세로 목록’): 굵은 파이형 고리(구멍 지름 약 30%), 가운데 글자 없음,
 * 12시부터 시계 방향으로 받은 순서(저축·투자 → 지출 → 미계획), 조각 사이 틈 없음, 0%는 그리지 않음.
 * 조각 하나 = 열린 호 하나(2026-12-03, 예전 dasharray 방식은 12시 자리에 쐐기가 겹쳐 보였음).
 * 크기는 CSS(.hg-plansum__donut: 요약은 월 수입 오른쪽 지름 64(2026-12-29 A안, 예전 가운데 140), W-01t 축소판 26). 그래픽이라 뜻은 화면 읽기 이름과 범례 글자로 전함
 */
export function PlanDonut({
  parts,
  label,
}: {
  parts: { kind: PlanPartKind; percent: number }[];
  label?: string;
}) {
  // 조각 하나 = 열린 호 하나(2026-12-03 사용자 제보 “그래프가 좀 이상해 보이는데”). 예전에는 닫힌 원 하나에
  // stroke-dasharray로 조각을 냈는데, 굵은 선(14)에 닫힌 길의 이음(miter)이 생겨 12시 자리에 쐐기 모양이 겹쳐 보였다.
  const R = 13;
  const at = (pct: number) => {
    const rad = ((pct * 3.6 - 90) * Math.PI) / 180;
    // 소수점 세 자리(부동소수점 찌꺼기 없이 “M 21 8 …”)
    const round = (n: number) => Number(n.toFixed(3));
    return [round(21 + R * Math.cos(rad)), round(21 + R * Math.sin(rad))] as const;
  };
  let from = 0;
  return (
    <svg className="hg-plansum__donut" viewBox="0 0 42 42" role="img" aria-label={label}>
      {parts
        .filter((p) => p.percent > 0)
        .map((p) => {
          const a = from;
          from += p.percent;
          const cls = `hg-plansum__slice hg-plansum__slice--${p.kind}`;
          // 100%면 호로 그릴 수 없음(시작점 = 끝점): 원 하나로
          if (p.percent >= 100)
            return <circle key={p.kind} className={cls} cx="21" cy="21" r={R} />;
          const [x0, y0] = at(a);
          const [x1, y1] = at(from);
          return (
            <path
              key={p.kind}
              className={cls}
              d={`M ${x0} ${y0} A ${R} ${R} 0 ${p.percent > 50 ? 1 : 0} 1 ${x1} ${y1}`}
            />
          );
        })}
    </svg>
  );
}

export interface PlanSummaryPerson {
  id: string;
  name: string;
  amount: ReactNode;
  /** 화면 읽기 이름(없으면 “이름 금액”) */
  label?: string;
  /** 내 줄만: 누르면 금액 시트. 없으면 보기만 */
  onOpen?: () => void;
  /** 상대가 금액을 입력하기 전 이름과 금액 대신 표시하는 안내 */
  note?: string;
  /** 요약 왼쪽에 겹쳐 표시하는 Avatar */
  art?: ReactNode;
}

/**
 * 요약 카드(2026-12-29 사용자 결정 ‘W-01 월 수입 계획 상세 A안’): 왼쪽 이름표 “월 수입” + 큰 금액(밑줄), 그 오른쪽에 지름 64 도넛,
 * (두 사람이면 그 아래 사람 줄,) 16 아래 범례 표 — 저축·투자·지출 줄은 ● + 이름 + 작은 회색 비율 + 오른쪽 끝 묶음 합계(원 단위),
 * 여백을 두고 아래에 미계획 줄(0원이면 없음, 2026-12-29 구분선 없앰). 넘치면 그 줄이 점 없이 “월 수입 초과” + 양수 빨강 금액 하나(경고 문장 없음).
 * empty면 도넛·범례 없이 굵은 문장 + 옅은 오렌지 블록 버튼(월급 0원, “월급 입력하기”).
 * people을 주면 큰 금액 아래에 겹친 아바타와 사람별 금액을 한 줄로 표시한다.
 */
export function PlanSummary({
  label,
  amount,
  onAmount,
  people,
  title,
  titleError,
  bar,
  barLabel,
  legend,
  table,
  empty,
}: {
  /** 이름표(“월급”) */
  label: string;
  /** 큰 금액 글자(금액 가리기면 앱이 화면 읽기 글자를 붙인 노드로) */
  amount: ReactNode;
  /**
   * 큰 금액을 누르는 길(2026-12-17 사용자 결정 “+랑 밑줄 경로 없애고 금액에 밑줄로 경로 만들자”):
   * 금액 글자에 밑줄이 붙고 누르면 수입 기록(W-20b)으로. 예전 이름표 옆 원형 ‘+’ 버튼은 없앰
   */
  onAmount?: { label: string; onClick: () => void };
  people?: PlanSummaryPerson[];
  /** 굵은 한 문장(숫자는 <em>) */
  title?: ReactNode;
  /** 굵은 문장을 오류 빨강으로(“계획이 월급보다 25만 원 많아요”) */
  titleError?: boolean;
  /** 도넛 조각 퍼센트(0은 그리지 않음). 합 100 */
  bar?: { kind: PlanPartKind; percent: number }[];
  /** 도넛 화면 읽기 이름(“저축·투자 40%, 지출 52%, 미계획 8%”) */
  barLabel?: string;
  /**
   * 범례 줄(2026-12-29 ‘W-01 요약 A안’: 도넛 아래 전체 폭 표, 줄 최소 높이 32). ● + 이름 15/400 `ink-2` + 바로 옆 percent 13/400 `slate`
   * + 오른쪽 끝 amount 15/700 `ink`(저축·투자·지출은 묶음 합계, 금액 가리기면 •••).
   * 미계획 줄(kind free)은 위 여백 16 아래(2026-12-29 구분선 없앰): percent 없이 amount(남은 금액) 또는 people. short(넘침)면 점 없이 이름 “월 수입 초과”를 받고 amount(양수)만 danger
   */
  legend?: {
    kind: PlanPartKind;
    name: string;
    percent?: number;
    amount?: ReactNode;
    short?: boolean;
    /**
     * 사람마다 나눠 보여 줄 금액(2026-12-18 사용자 결정 “미계획 자리에 냥·댕처럼 각각 나눠진 걸로”, 2026-12-29 A안: 사람마다 한 줄씩 세로):
     * 미계획 줄에만 준다. 오른쪽에 “{이름} {금액}”을 사람 수만큼 줄 바꿔 둔다(이름 13 slate + 금액 15/700 ink,
     * 그 사람 몫이 제 월 수입을 넘으면 short로 금액만 danger). amount와 함께 주면(둘의 합이 넘침) amount가 첫 줄, 사람 줄은 그 아래
     */
    people?: { id: string; name: string; amount: ReactNode; short?: boolean }[];
  }[];

  /**
   * 저축·투자 0원 행동 줄(2026-11-27 사용자 결정 ‘저축·투자 0원 요약 ①’):
   * 왼쪽 40 둥근 사각 칸(surface-alt + ink-2 Phosphor plus) + 두 줄(위 13/400 slate, 아래 15/700 ink) + 오른쪽 ›, 줄 전체가 버튼.
   * 화면 읽기 이름은 두 줄을 이은 문장. 주면 도넛·범례 대신 이 줄 + table
   */
  /** 저축·투자 0원일 때 도넛·범례 대신 작은 표(지출 / 미계획): 이름 15/400 ink-2 + 오른쪽 값 15/700, short면 값만 danger */
  table?: { key: string; name: string; amount: ReactNode; short?: boolean }[];
  /** 월급 0원 상태 */
  empty?: { title: ReactNode; action?: { label: string; onClick: () => void } };
  /**
   * 미리보기(2026-12-03 사용자 결정 “계획이 하나도 없을 때도 있을 때와 같은 모습으로, 그래프와 빈 값은 임의 값으로 블러”):
   * title·bar·legend에 받은 임의 값을 흐리게 깔고 화면 읽기에서 숨긴다(empty.title 대신).
   * 월급 금액과 아래 행동 버튼은 그대로 선명하고 누를 수 있다
   */
}) {
  // 2026-12-29 ‘W-01 요약 A안’: 도넛은 월 수입 이름표·큰 금액 오른쪽(지름 64, 세로 가운데). table(줄 없음)이면 없음
  const donut = !table && bar ? <PlanDonut parts={bar} label={barLabel} /> : null;
  const body = (
    <>
      <div className={cx('hg-plansum__sal', donut && 'hg-plansum__sal--donut')}>
        <div className="hg-plansum__head">
          <p className="hg-plansum__label">{label}</p>
        </div>
        <p className="hg-plansum__amt">
          {onAmount ? (
            <button
              type="button"
              className="hg-plansum__amtbtn"
              aria-label={onAmount.label}
              onClick={onAmount.onClick}
            >
              {amount}
            </button>
          ) : (
            amount
          )}
        </p>
        {donut}
      </div>
      {people && people.length > 0 && (
        <div className="hg-plansum__people">
          <span className="hg-avatars" aria-hidden="true">
            {people.map((person) => (
              <Fragment key={person.id}>{person.art}</Fragment>
            ))}
          </span>
          <ul className="hg-plansum__plist" aria-label={label} role="list">
            {people.map((x) => {
              const inner = (
                <>
                  {x.note ? (
                    <span className="hg-plansum__pnote">{x.note}</span>
                  ) : (
                    <>
                      <span className="hg-plansum__pname">{x.name}</span>{' '}
                      <span className="hg-plansum__pamt">{x.amount}</span>
                    </>
                  )}
                </>
              );
              return (
                <li key={x.id}>
                  {x.onOpen ? (
                    <button
                      type="button"
                      className="hg-plansum__person"
                      aria-label={x.label}
                      onClick={x.onOpen}
                    >
                      {inner}
                    </button>
                  ) : (
                    <span className="hg-plansum__person" aria-label={x.label}>
                      {inner}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
  // 문장·도넛·범례 자리: 비었으면 안내 문장 한 줄
  const plan = (
    <>
      {title && (
        <p className={cx('hg-plansum__title', titleError && 'hg-plansum__title--error')}>{title}</p>
      )}
      {table && table.length > 0 && (
        <ul className="hg-plansum__table" role="list">
          {table.map((r) => (
            <li key={r.key} className={cx(r.short && 'is-short')}>
              <span className="hg-plansum__tname">{r.name}</span>
              <span className="hg-plansum__tval">{r.amount}</span>
            </li>
          ))}
        </ul>
      )}
      {/* 2026-12-02 사용자 결정: 저축·투자 0원일 때 도넛 자리에 두던 행동 줄은 없앰
              (바로 아래 저축·투자 묶음의 ‘+ 저축·투자 추가’와 같은 곳으로 가는 버튼이 한 화면에 둘이었음) */}
      {/* 2026-12-29 ‘W-01 요약 A안’: 도넛은 위 월 수입 오른쪽으로 갔고 여기는 범례 표만.
          저축·투자·지출 줄 = ● + 이름 + 작은 회색 비율 + 오른쪽 끝 묶음 합계, 미계획 줄 = 여백 아래(넘치면 점 없이 ‘월 수입 초과’ + 양수 빨강) */}
      {!table && legend && legend.length > 0 && (
        <div className="hg-plansum__chart">
          <ul className="hg-plansum__legend" role="list">
            {legend.map((l) => {
              const people = l.people && l.people.length > 0 ? l.people : undefined;
              return (
                <li
                  key={l.kind}
                  className={cx(
                    l.kind === 'free' && 'hg-plansum__legend--free',
                    l.short && 'is-short',
                  )}
                >
                  {/* 넘친 줄은 도넛에 조각이 없으니 점도 없음 */}
                  {!l.short && (
                    <i
                      className={`hg-plansum__dot hg-plansum__seg--${l.kind}`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="hg-plansum__lname">{l.name}</span>
                  {l.percent !== undefined && (
                    <span className="hg-plansum__lpct">{`${l.percent}%`}</span>
                  )}
                  {(l.amount !== undefined || people) && (
                    <span className="hg-plansum__lright">
                      {l.amount !== undefined && (
                        <span className="hg-plansum__ltotal">{l.amount}</span>
                      )}
                      {people && (
                        <span className="hg-plansum__lpeople">
                          {people.map((x) => (
                            <span key={x.id} className={cx(x.short && 'is-short')}>
                              <span className="hg-plansum__pername">{x.name}</span>{' '}
                              <span className="hg-plansum__perval">{x.amount}</span>
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
  // 2026-12-04 사용자 결정 “블러 다 빼고”: 줄이 없을 때 흐린 임의 값 미리보기(hg-preview)는 없앰
  return (
    <section className="hg-plancard hg-plansum" aria-label={label}>
      {body}
      {empty && <p className="hg-plansum__title">{empty.title}</p>}
      {plan}
      {empty?.action && (
        <button
          type="button"
          className="hg-plan__block hg-plan__block--soft"
          onClick={empty.action.onClick}
        >
          {empty.action.label}
        </button>
      )}
    </section>
  );
}

/**
 * 묶음 카드(저축·투자, 지출). 머리 = 한 줄 “저축·투자” 왼쪽 + 합계 오른쪽, 둘 다 13/400 slate(2026-11-26 ‘W-01 정리 A안’:
 * 큰 합계 22/700·묶음 ⋯는 없앰, 동작은 화면 머리 ⋯ 하나). sum이 없으면 합계를 그리지 않음(W-01은 0원이면 숨김, 2026-11-27).
 * 아래 줄들(ReceiptRows)과 끝 ‘+ … 추가’ 줄(AddRow block, 2026-11-27 PlanAdd를 AddRow로 합침).
 * id는 주소 `#saving`으로 스크롤할 자리
 */
export function PlanCard({
  title,
  sum,
  id,
  add,
  children,
}: {
  title: string;
  sum?: ReactNode;
  id?: string;
  /**
   * 머리 오른쪽 ‘+’ 버튼(2026-12-03 사용자 결정 “저축·투자 추가, 지출 추가는 + 아이콘만 남기고
   * 각각 저축·투자, 지출 제목과 space-between 자리로”). 묶음 끝 AddRow 자리를 대신한다.
   * label은 화면 읽기 이름(“+ 저축·투자 추가”)
   */
  add?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <section id={id} className="hg-plancard" aria-label={title}>
      <div className="hg-plancard__head">
        {/* 2026-12-04 사용자 결정 “+ 옆 총액은 그냥 타이틀 아래에 붙도록”: 제목 위 + 합계 아래 한 묶음, ‘+’만 오른쪽 */}
        <span className="hg-plancard__headl">
          <h3 className="hg-plancard__title">{title}</h3>
          {sum && <span className="hg-plancard__sum">{sum}</span>}
        </span>
        <span className="hg-plancard__headr">
          {add && (
            <button
              type="button"
              className="hg-addrow hg-addrow--icon"
              aria-label={add.label}
              onClick={add.onClick}
            >
              <span className="hg-addrow__icon" aria-hidden="true">
                <PlusIcon />
              </span>
            </button>
          )}
        </span>
      </div>
      {children}
    </section>
  );
}
