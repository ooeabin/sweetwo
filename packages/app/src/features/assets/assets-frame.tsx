import { AddText, Button } from '@sweetwo/ui';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainFrame } from '../frame';
import { copy } from './copy';

// 자산 관리 첫 화면(F-01) 틀: 화면 제목 “자산 관리”(서랍에 줄이 없어 탭 이름) + 넓은 창 ‘+ 추가’.
// 2026-11-30 ‘A안 한 장 목록’: 하위 탭(요약/자산/부채, LineTabs)은 없앰. 종류 목록(F-02)·달마다 순자산(F-01b)은 ‹ 머리의 하위 화면
export function AssetsFrame({ children }: { children: ReactNode }) {
  const nav = useNavigate();
  return (
    <MainFrame
      current="assets"
      page={{
        title: copy.title,
        actions: (
          // 넓은 창만. 좁은 창은 묶음 끝 ‘+ 자산 추가’·‘+ 부채 추가’ 줄(2026-11-09 + 버튼 대신).
          // 메뉴 제목 줄 ‘추가’는 보조 버튼(DESIGN.md, 2026-11-12 QA 8구간 S8-11)
          <Button
            variant="secondary"
            className="hg-wide-only"
            aria-label={copy.add}
            onClick={() => nav('/assets/new')}
          >
            <AddText>{copy.add}</AddText>
          </Button>
        ),
      }}
      columns={[
        <div key="c" className="hg-stack">
          {children}
        </div>,
      ]}
    />
  );
}
