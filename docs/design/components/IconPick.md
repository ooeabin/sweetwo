# IconPick

아이콘 하나 고르기 격자(2026-12-18 사용자 결정 ‘직접 정하기 아이콘’). 이름을 직접 입력해 만든 저축·투자·지출 줄에 그림을 붙이려고 이름 시트에서 같이 고른다(spec 20 W-11 고친 점 ‘직접 정하기 아이콘’, Illustrations 14번 표).

- 쓰는 곳: 앱 `features/salary/name-sheet.tsx` `NameSheet`(`artSet`을 줄 때) — W-11 ‘직접 정하기’(저축·투자 세트), W-01e ‘직접 정하기’·W-01d ‘항목 이름’(지출 세트). 이름 칸 아래, 질문 글자 “아이콘”(`hg-field__label`) 다음.
- 소비자가 주는 것: 그룹 이름(`label`, 화면 읽기), 칸 목록(그림 키 + 이름표), 고른 키, 고를 때 동작. 한 줄 칸 수 `columns`(기본 4, 3도 됨).
- 모양 `hg-iconpick`: 4칸 격자(칸 사이 `space-2`), 12개면 4칸 × 3줄로 한 화면에 다 보인다(스크롤·탭 없음).
- 칸 `hg-iconpick__item`: 높이 76(누르는 칸 44 이상), radius 16, 그림 40px(`hg-iconpick__art`, `contain`) + 아래 이름표 13(`text-caption`, 넘치면 말줄임).
  - 안 고른 칸: 흰 바탕(`surface`) + 1px `hairline` 테두리 + 이름표 `slate`. 마우스를 올리면 테두리 `border-control`.
  - 고른 칸: 앱 공통 ‘카드 줄 테두리형’(2026-12-10, DESIGN.md ‘고르기’)과 같은 표시 — 옅은 오렌지 판(`accent-app-soft`) + 오렌지 테두리(1px + inset 1px = 보이는 2px, 칸 크기가 안 흔들림) + 이름표 `ink` 700 + 오른쪽 위 오렌지 체크 원(20px `accent-app` 채움 + `on-accent-app` 체크, `hg-iconpick__check`). 뜻은 체크 원 모양과 화면 읽기 `aria-checked`로도 전한다.
- 늘 한 칸이 골라져 있다(‘안 고름’ 상태 없음). 고른 키가 목록에 없으면 첫 칸이 고른 상태로 보인다.
- 그림 파일이 없는 칸은 이름표만 남는다(칸은 고를 수 있어야 하므로 칸째 숨기지 않음, 그림 자리만 비움).
- 접근성: `role="radiogroup"` + 그룹 이름, 칸마다 `role="radio"` `aria-checked`, 화면 읽기 이름 = 이름표(그림은 장식 alt 빈 값). 키보드는 라디오 그룹 방식 — Tab은 고른 칸에만 멈추고, ←→는 한 칸, ↑↓는 한 줄(칸 수만큼), Home·End는 처음·끝, 끝에서 넘기면 반대쪽으로 돈다. 옮기면서 바로 고른다. 포커스 고리는 앱 공통 `focus-ring`.
- 다크 모드는 토큰이 처리한다. ‘동작 줄이기’면 색 바뀜 움직임도 없다.
- React 래퍼 `IconPick`(packages/ui). 그림은 `Illustration`이 그린다(다크 전용 파일이 있으면 그것).
