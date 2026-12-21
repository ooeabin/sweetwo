# FolderCard

폴더 카드. 자산 관리 F-01 폴더 홈(2026-12-20 ‘폴더 재구성’, 23 F-01)에서 한 side(자산/부채) 폴더 하나를 큰 카드로 보여 준다. 카드 전체가 버튼이고 누르면 그 side의 F-02 폴더 열기(`?side=`)로 간다.

- 소비자가 주는 것: `art`(폴더 그림 이름, 지금 `hub-assets-folder`), `title`(“자산”/“부채”, 15/700), `value`(side 합계, 17/700), `count`(“항목 3개” 보조, 13 `stone`), `tone`(`asset`/`debt`), `onClick`, `ariaLabel`(“자산 폴더 열기”).
- 생김새(`hg-folder`): 플랫 톤 — 흰 카드(`surface`) + 1px `hairline` 테두리 + `radius-xl` + 옅은 그림자(`shadow-1`). 왼쪽 폴더 그림 44px → 글 묶음(제목 15/700 + 합계 17/700) → 오른쪽 끝에 항목 수 13 `stone`(2026-12-21 사용자 결정 “항목 개수는 화살표 왼쪽 옆으로 배치” → 같은 날 “여기선 화살표 제거”, 예전에는 합계 아래 보조 줄). 카드 전체가 버튼이라 ›가 없어도 누르는 것임이 보인다. 위 가장자리 폴더 탭 띠(`::before`, 자산 `invest` 초록·부채 `goal` 모래색)는 2026-12-21 사용자 제보(“위쪽 보더에 살짝 초록빛깔 선이 보임”)로 없앴다 — 테두리에 색이 번진 것처럼 보였다. ‘폴더’ 느낌은 왼쪽 폴더 그림이 전하고, 자산/부채 구분은 제목 글자가 전한다.
- 과한 스큐어모픽 금지: 접힘·종이 질감·그림자 겹침 없이 디자인 시스템 카드 그대로. 새 hex·임의 px 없이 토큰·기존 radius만. 다크 모드는 토큰이 처리.
- 그림이 없으면(파일 없음) 그림 자리는 그리지 않는다(Illustrations 숨김 규칙, `hasIllustration`).
- 상호작용: 다른 누르는 카드와 같게 `focus-visible` 포커스 링(ink) + hover `shadow-2` + active `scale(0.98)`, ‘동작 줄이기’면 전환·scale 없음.
- 여러 폴더 카드는 `section.hg-folders`로 세로 `space-3` 간격. F-01에서는 달마다 순자산 막대 아래 `Band` → `hg-folders`(자산·부채) → `Band` → 순위 줄.
- 마크업: `button.hg-folder.hg-folder--{asset|debt}` > `span.hg-folder__art`(`Illustration`) + `span.hg-folder__text`(`__title` + `__value`) + `span.hg-folder__count`(오른쪽 끝). ›는 2026-12-21 사용자 결정(“여기선 화살표 제거”)으로 없앴다.
