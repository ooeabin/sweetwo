import type { ReactNode } from 'react';
import { Button } from './Button';
import { cx } from './cx';
import { Icon } from './Icon';
import { Illustration, hasIllustration } from './Illustration';

// 홈 허브(docs/design/components/HomeHub.md, 2026-11-09 상자로 이동하는 허브 홈): 회색 바탕 위 크기가 다른 흰 상자.
// Hub(격자) > SaveTogether(H-10 같이 모으기, 따로 파일), HubLine(H-11 이번 달 한 줄, 날짜 없는 사람은 PeriodBar),
// HubBand(할 일·초대 띠, 코코아 채움, 8번만 글자 버튼 둘 secondary), HubBox(월급 상자 H-15, 2026-11-17, 2026-11-18부터 줄마다 따로 이동),
// HubTile(반 칸 타일, point = 오렌지 채운 포인트 상자 하나, 2026-11-17부터 자산 관리 타일).
// 2026-11-13 v2.2(ADR 0009): HubHero(H-03)·HubSaving(H-02)은 없앰.

export function Hub({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="hg-hub" aria-label={label}>
      {children}
    </section>
  );
}

/**
 * 홈 할 일·초대 띠(코코아). 띠 전체가 이동 버튼, 닫기(✕) 없음(2026-11-11: 끝내거나 기간이 지나면 사라짐).
 * secondary(2026-11-13, H-06 8번만, hg-hubband--two): 띠 전체가 아니라 둘째 글자 버튼(“이미 정했어요”) + 첫째 이동 글자가 따로
 */
export function HubBand({
  text,
  art,
  go,
  roll,
  label,
  onClick,
  secondary,
}: {
  text: string;
  /** 글자 왼쪽 24px 그림(2026-12-15 사용자 결정 “리포트 느낌 이모지 하나”). 파일이 없으면 칸째 없음 */
  art?: string;
  /** 오른쪽 이동 글자(“체크하기”). 없으면 꺾쇠만 */
  go?: string;
  /**
   * 롤링 띠(2026-12-31 사용자 결정 ‘홈 띠 롤링’, 예전 묶음 띠 “+n ›”): 줄이 둘 이상이면 `items`가 4초마다 위로 한 줄씩
   * 밀려 올라가고(`index`가 지금 줄), 오른쪽에 작은 “1/3”. 동작 줄이기면 부모가 index를 바꾸지 않아 첫 줄만 보인다
   */
  roll?: { items: string[]; index: number };
  /** 화면 읽기 이름(묶음 띠 “할 일 2개”). 없으면 보이는 글자 */
  label?: string;
  onClick: () => void;
  /** 둘째 글자 버튼(띠 8번 “이미 정했어요”) */
  secondary?: { text: string; onClick: () => void };
}) {
  if (secondary)
    return (
      <div className="hg-hubband hg-hubband--two hg-hub__full" role="group" aria-label={text}>
        <span className="hg-hubband__text">{text}</span>
        <span className="hg-hubband__btns">
          <button
            type="button"
            className="hg-hubband__btn hg-hubband__btn--quiet"
            onClick={secondary.onClick}
          >
            {secondary.text}
          </button>
          <button type="button" className="hg-hubband__btn" onClick={onClick}>
            {go}
          </button>
        </span>
      </div>
    );
  // 2026-12-31 사용자 결정: 띠 오른쪽 꺾쇠(›)는 없앰. 이동 글자(“초대하기”, “체크하기”)만 남김
  if (roll && roll.items.length > 1) {
    const n = roll.items.length;
    const i = ((roll.index % n) + n) % n;
    return (
      <div className="hg-hubband hg-hub__full hg-hubband--roll">
        <button type="button" className="hg-hubband__main" aria-label={label} onClick={onClick}>
          {art && <Illustration name={art} className="hg-hubband__art" />}
          <span className="hg-hubband__ticker" aria-hidden="true">
            <span
              className="hg-hubband__track"
              style={{ transform: `translateY(-${i * 22}px)` }}
            >
              {roll.items.map((t, k) => (
                <span key={k} className="hg-hubband__text">
                  {t}
                </span>
              ))}
            </span>
          </span>
          <span className="hg-hubband__count" aria-hidden="true">
            {i + 1}/{n}
          </span>
        </button>
      </div>
    );
  }
  return (
    <div className="hg-hubband hg-hub__full">
      <button type="button" className="hg-hubband__main" aria-label={label} onClick={onClick}>
        {art && <Illustration name={art} className="hg-hubband__art" />}
        <span className="hg-hubband__text">{text}</span>
        {go && <span className="hg-hubband__go">{go}</span>}
      </button>
    </div>
  );
}

/**
 * 이번 달 한 줄(H-11, 2026-11-13 hg-hubline): 흰 얇은 상자 두 칸. 왼쪽 문장(두 줄까지) + 회색 보조 + 오른쪽 이동 글자.
 * 날짜 없는 사람의 막대 상태(H-13)는 문장 자리에 bar(PeriodBar). 상자 전체가 버튼, 화면 읽기는 label(없으면 보이는 글자)
 */
export function HubLine({
  text,
  sub,
  go,
  bar,
  label,
  onClick,
}: {
  text?: ReactNode;
  sub?: ReactNode;
  /** 오른쪽 이동 글자(“확인하기”). 없으면 꺾쇠만 */
  go?: string;
  /** 문장 자리 대신(PeriodBar) */
  bar?: ReactNode;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="hg-hubline" aria-label={label} onClick={onClick}>
      <span className="hg-hubline__text">
        {bar ?? <span className="hg-hubline__main">{text}</span>}
        {sub && <span className="hg-hubline__sub">{sub}</span>}
      </span>
      <span className="hg-hubline__go" aria-hidden={go ? undefined : true}>
        {go}
        <Icon name="chevron-right" size={16} />
      </span>
    </button>
  );
}

export interface HubBoxRow {
  key: string;
  /** 이름표(메뉴 서랍 하위 줄과 같음). 값이 있으면 위 작은 회색 13/400, 없으면 이동 줄 15/400 `ink-2` */
  name: string;
  /** 줄 앞 장식 그림 이름. */
  art?: string;
  /** 상태 값(짧게). 이름표 아래 17/700 `ink`(2026-11-26 ‘홈 A안’) */
  value?: ReactNode;
  /** 값 아래 회색 보조 13 */
  sub?: ReactNode;
  /** 확인할 게 있음(2026-11-26부터 값은 늘 굵게라 생김새 차이 없음, 클래스만 남김) */
  alert?: boolean;
  /** 화면 읽기 이름(“이번 달 월급 체크, 2개 남음”) */
  label?: string;
  /** 이 줄을 누르면 */
  onClick: () => void;
  /**
   * 이 줄이 빈 상태일 때 다음 행동(2026-11-26 사용자 결정 ‘빈 상태 A안’ 보충: 화면 일부만 빈 상태 = 보조 버튼).
   * 있으면 줄은 버튼이 아니라 묶음(`hg-hubbox__row--action`): 이름표 왼쪽 + 오른쪽 작은 회색 보조 버튼(sm, 보이는 높이 32, 2026-11-26 ‘홈 상자 안은 작은 보조 버튼’)이 onClick. value·›는 그리지 않음
   */
  action?: string;
  /**
   * 상자의 주인공 줄(2026-12-14 사용자 결정 “가장 중요한 기능인 이번 달 수입 체크와 템플릿이 눈에 안 들어온다”):
   * 값이 28/700으로 커진다(`hg-hubbox__row--hero`). 상자에 하나만
   */
  hero?: boolean;
  /** 주인공 줄의 확인 진행(확인·건너뛴 줄 ÷ 내 줄 전체). 줄이 없으면 그리지 않는다 */
  progress?: { done: number; total: number; label: string };
}

/**
 * 월급 상자(H-15, 2026-11-17 홈 순서를 메뉴 서랍과 같게, 2026-11-18 줄마다 따로 이동):
 * 흰 넓은 상자. 머리 “월급”(15/700, 글자만, 누를 수 없음) + 줄 둘(button.hg-hubbox__row).
 * 2026-11-26 ‘홈 A안’(DESIGN.md ‘강약 기준 2026-11-26’): 줄은 두 줄 — 위 이름표 13/400 `slate` + 아래 값 17/700 `ink` + 오른쪽 ›(높이 64).
 * 값이 없는 줄은 이동 줄(`hg-hubbox__row--nav`): 이름 한 줄 15/400 `ink-2` + ›(높이 56).
 * 줄 전체가 눌리고(44px 이상), Tab은 줄마다 한 번. 상자 전체 버튼과 “자세히 보기 ›”는 없음
 */
export function HubBox({
  title,
  rows,
  hideTitle = false,
  paper = false,
}: {
  title: string;
  rows: HubBoxRow[];
  /**
   * 뜯어 낸 공책 한 장(2026-12-14 사용자 결정 “홈에 월 수입 영역 자체를 특별한 디자인으로, 노트 디자인”):
   * 찢긴 윗변 + 옅은 줄이 있는 종이. 핀은 같은 날 사용자 결정으로 뺐다(“핀은 일단 빼자”).
   * 홈에서 이 상자 하나만 종이이고, 타일·띠는 그대로
   */
  paper?: boolean;
  /**
   * 제목을 눈에 안 보이게(화면 읽기에는 그대로). 2026-12-14 사용자 결정 ‘홈에 월 수입 타이틀 제거’:
   * 상자 안 줄 이름(‘이번 달 수입 체크’, ‘월 수입 계획 템플릿’)이 이미 무엇인지 말해 준다
   */
  hideTitle?: boolean;
}) {
  return (
    <div
      className={cx(
        'hg-hubbox hg-hub__wide',
        hideTitle && 'hg-hubbox--notitle',
        paper && 'hg-hubbox--paper',
      )}
      role="group"
      aria-label={title}
    >
      <span className={hideTitle ? 'hg-sr' : 'hg-hubbox__title'}>{title}</span>
      <div className="hg-hubbox__list">
        {rows.map((r) => {
          const art = r.art && <Illustration name={r.art} className="hg-hubbox__art" />;
          if (r.action)
            return (
              <div
                key={r.key}
                className="hg-hubbox__row hg-hubbox__row--action"
                role="group"
                aria-label={r.name}
              >
                {art}
                <span className="hg-hubbox__val">
                  <span className="hg-hubbox__name">{r.name}</span>
                </span>
                <Button variant="secondary" size="sm" onClick={r.onClick}>
                  {r.action}
                </Button>
              </div>
            );
          const hasValue = r.value !== undefined && r.value !== null && r.value !== '';
          // 진행 막대는 줄이 하나라도 있고 다 확인하지 않았을 때만(그래픽이라 뜻은 값 글자가 전한다)
          const prog = r.hero && r.progress && r.progress.total > 0 ? r.progress : null;
          return (
            <button
              key={r.key}
              type="button"
              className={cx(
                'hg-hubbox__row',
                !hasValue && 'hg-hubbox__row--nav',
                r.hero && 'hg-hubbox__row--hero',
              )}
              aria-label={r.label}
              onClick={r.onClick}
            >
              {art}
              <span className="hg-hubbox__val">
                <span className="hg-hubbox__name">{r.name}</span>
                {hasValue && (
                  <span className={cx('hg-hubbox__main', r.alert && 'hg-hubbox__main--alert')}>
                    {r.value}
                  </span>
                )}
                {prog && (
                  <span className="hg-hubbox__prog">
                    <span className="hg-hubbox__bar" aria-hidden="true">
                      <span
                        className="hg-hubbox__barfill"
                        style={{ width: `${Math.round((prog.done / prog.total) * 100)}%` }}
                      />
                    </span>
                    <span className="hg-hubbox__count">{prog.label}</span>
                  </span>
                )}
                {r.sub && <span className="hg-hubbox__sub">{r.sub}</span>}
              </span>
              <span className="hg-hubbox__go" aria-hidden="true">
                <Icon name="chevron-right" size={16} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function HubTile({
  title,
  sub,
  hint,
  sub2,
  value,
  foot,
  small,
  art,
  stackArt,
  point,
  badge,
  label,
  onClick,
  className,
  action,
}: {
  title: string;
  /** 값 아래 작은 이름표(13/400 `slate`, “순자산”) */
  sub?: ReactNode;
  /** 값이 없을 때 sub를 이동 안내 글자로(15/400 `ink-2`, “+ 사용할 곳 메모 추가”, “기념일을 입력해 보세요”, 2026-11-26 ‘홈 A안’) */
  hint?: boolean;
  /** 보조 둘째 줄 */
  sub2?: ReactNode;
  value?: ReactNode;
  /** 값 아래 작은 줄(자산 관리 타일 “자산 4,200만 원, 부채 7,330만 원”, 2026-11-20). 두 줄까지 */
  foot?: ReactNode;
  /** 타일의 제목 왼쪽에 표시할 장식 그림 이름. */
  art?: string;
  /** 같은 그림을 세 겹으로 표시. */
  stackArt?: boolean;
  small?: boolean;
  /** 홈의 자산 관리 타일에 포인트 바탕을 적용. */
  point?: boolean;
  /** 보조 줄 오른쪽 작은 회색 알약(자산 관리 타일 “상위 38%”, 2026-11-11) */
  badge?: string;
  /** 화면 읽기 이름(없으면 보이는 글자) */
  label?: string;
  onClick: () => void;
  /** 격자 자리(H-12 두 칸 hg-hub__wide, 2026-11-13) */
  className?: string;
  /**
   * 상자가 빈 상태일 때 다음 행동(2026-11-26 사용자 결정 ‘빈 상태 A안’ 보충, H-12 “+ 사용할 곳 메모 추가”):
   * 있으면 상자는 버튼이 아니라 묶음(`hg-hubtile--action`): 제목 + 그 아래 작은 회색 보조 버튼(sm, 보이는 높이 32, 2026-11-26 ‘홈 상자 안은 작은 보조 버튼’)이 onClick. sub·value는 그리지 않음. 2026-11-26 H-12가 홈에서 없어져 지금 쓰는 곳 없음
   */
  action?: string;
}) {
  if (action)
    return (
      <div
        className={cx('hg-hubtile hg-hubtile--action', small && 'hg-hubtile--sm', className)}
        role="group"
        aria-label={title}
      >
        <span className="hg-hubtile__title">{title}</span>
        <Button variant="secondary" size="sm" onClick={onClick}>
          {action}
        </Button>
      </div>
    );
  const illustrated = hasIllustration(art);
  return (
    <button
      type="button"
      className={cx(
        'hg-hubtile',
        small && 'hg-hubtile--sm',
        point && 'hg-hubtile--point',
        illustrated && 'hg-hubtile--illustrated',
        className,
      )}
      aria-label={label}
      onClick={onClick}
    >
      <span className="hg-hubtile__heading">
        {illustrated &&
          (stackArt ? (
            <span className="hg-hubtile__art hg-hubtile__art--stack" aria-hidden="true">
              <Illustration name={art} />
              <Illustration name={art} />
              <Illustration name={art} />
            </span>
          ) : (
            <Illustration name={art} className="hg-hubtile__art" />
          ))}
        <span className="hg-hubtile__title">{title}</span>
      </span>
      {/* 제목 아래 칸은 남은 자리를 다 쓰고 그 안에서 세로 가운데(2026-12-15 사용자 결정
          “자산 관리·캘린더의 타이틀 아래 영역도 위아래 기준 가운데”) */}
      <span className="hg-hubtile__body">
        {value !== undefined && <span className="hg-hubtile__value">{value}</span>}
        {badge ? (
          <span className="hg-hubtile__subrow">
            {sub && <span className="hg-hubtile__sub">{sub}</span>}
            <span className="hg-hubtile__badge">{badge}</span>
          </span>
        ) : (
          sub && (
            <span className={cx('hg-hubtile__sub', hint && 'hg-hubtile__sub--hint')}>{sub}</span>
          )
        )}
        {sub2 && <span className="hg-hubtile__sub">{sub2}</span>}
        {foot && <span className="hg-hubtile__foot">{foot}</span>}
      </span>
    </button>
  );
}

/**
 * 자산 순위 티저 막대(H-17): 종 모양을 가는 막대 10개로 줄인 장식. ‘우리’ 칸 하나만 진하다.
 * 진짜 값이 아니라 가려 둔 결과를 보여 주는 그림이라(CSS로 흐리게) 화면 읽기에서는 숨긴다
 */
const RANK_BARS = [18, 30, 46, 66, 86, 100, 90, 70, 48, 30];
const RANK_MINE = 6;

/**
 * 자산 순위 티저(H-17, 2026-12-15 사용자 결정 “그래프가 블러 처리된 영역이 있어서 클릭을 유도하면 좋을듯”,
 * 같은 날 “그래프는 막대그래프로 하고 배경은 흰색이 좋을듯, 너무 큼”·“이 영역 연한 보더 주자”):
 * 흰 넓은 상자(연한 테두리) 전체가 버튼. 왼쪽 글자 두 줄(제목 + 비교 기준 한 줄) + 오른쪽 흐릿한 작은 막대 그림.
 * 꺾쇠는 없다(2026-12-15 사용자 결정 “› 는 없애 보자”, H-04·H-08 타일과 같은 원칙).
 * 2026-12-29 사용자 승인 시안: 흐린 가짜 퍼센트 맛보기(“상위 10%”)는 없애고 `sub`에 무엇과 비교하는지(“전체 가구 기준”)를 쓴다.
 * 광고가 나오는 길이면 기준 앞에 작은 ‘광고’ 표시(RankRow와 같은 규칙)
 */
export function HubRank({
  title,
  sub,
  ad,
  adLabel,
  label,
  onClick,
}: {
  title: string;
  /** 제목 아래 비교 기준 한 줄(“전체 가구 기준”) */
  sub: ReactNode;
  ad?: boolean;
  adLabel?: string;
  /** 화면 읽기 이름 */
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="hg-hubrank hg-hub__wide" aria-label={label} onClick={onClick}>
      <span className="hg-hubrank__text">
        <span className="hg-hubrank__title">{title}</span>
        <span className="hg-hubrank__action">
          {ad && <span className="hg-hubrank__ad">{adLabel}</span>}
          <span className="hg-hubrank__sub">{sub}</span>
        </span>
      </span>
      <span className="hg-hubrank__bars" aria-hidden="true">
        {RANK_BARS.map((h, i) => (
          <span
            key={i}
            className={cx('hg-hubrank__bar', i === RANK_MINE && 'is-mine')}
            style={{ height: `${h}%` }}
          />
        ))}
      </span>
    </button>
  );
}

export interface HubUpcomingRow {
  key: string;
  /** “어머니 생신” */
  name: string;
  /** “D-8” */
  dday: string;
}

/**
 * 다가오는 날 상자(H-16, 2026-11-20): 흰 넓은 상자 전체가 버튼(→ 달력 Y-04). 머리 + 줄 최대 2개(이름 + D-n).
 * 일정이 없으면 홈이 그리지 않음. 꺾쇠는 없음(H-04·H-08 타일과 같은 원칙)
 */
export function HubUpcoming({
  title,
  rows,
  label,
  onClick,
}: {
  title: string;
  rows: HubUpcomingRow[];
  label?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="hg-hubup hg-hub__wide" aria-label={label} onClick={onClick}>
      <span className="hg-hubup__title">{title}</span>
      {rows.map((r) => (
        <span key={r.key} className="hg-hubup__row">
          <span className="hg-hubup__name">{r.name}</span>
          <span className="hg-hubup__dday">{r.dday}</span>
        </span>
      ))}
    </button>
  );
}
