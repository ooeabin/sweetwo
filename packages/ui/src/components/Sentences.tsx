import { splitSentences } from '@sweetwo/core';
import { Fragment, type ReactNode } from 'react';

// 문장별 줄바꿈(2026-12-02 사용자 결정, docs/DESIGN.md ‘정렬’ 문장 줄바꿈, components/Sentences.md).
// 가운데 정렬된 짧은 안내 문장에서 한 문장이 끝나면 다음 문장은 새 줄에서 시작한다(“초대가 만료됐어요.” / “새 코드를 요청해 주세요”).
// 문장마다 블록 조각(hg-sent)이라 한 문장 안 줄바꿈은 부모의 keep-all + balance가 맡는다.
// 글자(string)만 나눈다. 다른 ReactNode(그림, 굵은 글자 섞인 문장)는 그대로 그린다.
// 조각 사이에 공백 글자를 남겨 화면 읽기·복사는 원문 그대로 읽힌다.
export function Sentences({ children }: { children: ReactNode }) {
  if (typeof children !== 'string') return <>{children}</>;
  const parts = splitSentences(children);
  if (parts.length < 2) return <>{children}</>;
  return (
    <>
      {parts.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="hg-sent">{s}</span>
        </Fragment>
      ))}
    </>
  );
}
