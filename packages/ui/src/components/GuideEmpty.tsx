import type { ReactNode } from 'react';
import { Button } from './Button';
import { StickyBar } from './StickyBar';

/**
 * 안내 빈 상태(docs/design/components/EmptyState.md ‘안내 판 빈 상태’):
 * 작은 태그(선택) + 큰 제목 + 번호 3줄 + 흐린 예시 판 + 아래 고정 주 버튼.
 * 2026-11-25 사용자 확정(W-02 빈 상태 B안)에서 만든 모양을 2026-12-03 사용자 결정으로
 * 자산 관리 빈 상태(F-01)도 같이 쓰게 공용 컴포넌트로 뺐다.
 *
 * 예시 판은 ‘실제 화면 조각’이라 흰 카드 + 그림자(바탕 기준 ‘카드 테두리 없음’의 예외).
 * 그림이라 `aria-hidden`이고, 화면 읽기는 `sampleSr` 한 줄이 대신 읽는다.
 */
export function GuideEmpty({
  tag,
  title,
  steps,
  sampleHead,
  sampleTag,
  sampleSr,
  rows,
  dots,
  action,
  secondary,
}: {
  /** 제목 위 작은 글자(W-02는 “11월 30일 월급”). 없으면 제목만 */
  tag?: ReactNode;
  title: string;
  /** 번호가 붙는 줄 셋(설명 줄 없음) */
  steps: readonly string[];
  /** 예시 판 머리(“확인할 것 3개”) */
  sampleHead: string;
  /** 예시 판 꼬리표(“예시”) */
  sampleTag: string;
  /** 예시 판을 대신 읽는 한 줄 */
  sampleSr: string;
  /** 예시 판 줄: 이름 + 오른쪽 값 */
  rows: readonly { name: string; value: string }[];
  /** 줄 앞 확인 점(W-02 ‘확인할 것’ 목록만. 자산 목록에는 점이 없다) */
  dots?: boolean;
  action: { label: string; onClick: () => void; loading?: boolean };
  /** 주 버튼 아래 회색 글자 버튼(W-02 ‘직접 만들게요’). 없으면 주 버튼만 */
  secondary?: { label: string; onClick: () => void };
}) {
  return (
    <>
      <section className="hg-guide" aria-labelledby="guide-title">
        <div className="hg-guide__head">
          {tag}
          <h2 id="guide-title" className="hg-guide__title">
            {title}
          </h2>
        </div>
        <ol className="hg-guide__steps">
          {steps.map((t, i) => (
            <li key={t} className="hg-guide__step">
              <span className="hg-guide__num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="hg-guide__step-title">{t}</span>
            </li>
          ))}
        </ol>
        <p className="hg-sr">{sampleSr}</p>
        <div className="hg-guide__sample" aria-hidden="true">
          <span className="hg-guide__sample-badge">{sampleTag}</span>
          <div className="hg-guide__sample-head">{sampleHead}</div>
          {rows.map((r) => (
            <div key={r.name} className="hg-guide__sample-row">
              {dots && <i className="is-on" />}
              <span>{r.name}</span>
              <b>{r.value}</b>
              <em>›</em>
            </div>
          ))}
        </div>
      </section>
      <StickyBar pair={!!secondary}>
        <Button variant="primary" block loading={action.loading} onClick={action.onClick}>
          {action.label}
        </Button>
        {secondary && (
          <Button variant="link" block onClick={secondary.onClick}>
            {secondary.label}
          </Button>
        )}
      </StickyBar>
    </>
  );
}
