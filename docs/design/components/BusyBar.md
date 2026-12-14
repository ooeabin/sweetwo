# BusyBar

끝을 모르는 처리 중 막대(2026-12-14 사용자 결정, S-18 ‘파일을 만들고 있어요’). 처리 중 화면(`ProcessingState`)의 그림 자리(예전 `busy-file` 그림) 대신 제목 위에 둔다.

- 왜: 파일 만들기는 얼마나 남았는지 알 수 없어 퍼센트가 없다. 그래도 화면이 멈춘 게 아니라는 것을 움직임 하나로 보여 준다.
- 소비자가 주는 것: 화면 읽기 이름(`label`). 문구는 화면 제목과 같은 뜻으로 기능 폴더 `copy.ts`에(S-18 `exportingBar` “파일 만드는 중”). `ProcessingState`에서는 `bar` prop으로 넘긴다(`bar`가 있으면 그림 원 자리 대신 막대).
- 모양: 폭 100%(최대 160px), 높이 8px 알약(`radius-full`). 바탕 `bar-track`, 안의 조각(폭 40%)은 중립 `ink-2` — **오렌지 금지**(PeriodBar와 같은 중립 규칙: 저금 진행이 아니라 상태 표시). 제목과의 간격은 `hg-busy` 기본 `gap` + `space-2`.
- 움직임: 조각이 왼쪽 밖 → 오른쪽 밖으로 1.2초마다 계속 흐름(`ease-in-out`, 반복). ‘동작 줄이기’면 움직이지 않고 조각이 가운데에 멈춘 막대(뜻은 그대로 전해짐).
- 접근성: `role="progressbar"` + `aria-label`, 값(`aria-valuenow`)은 두지 않음(끝을 모르는 막대). 바깥 `ProcessingState`가 `role="status"`라 제목·보조 문장도 읽힘.
- 맨 위 2px 화면 이동 막대(TopLoading, `accent-app`)와는 다른 컴포넌트: 그쪽은 보던 화면 위에 떠 있고, 이쪽은 처리 중 화면 본문 안.

## 클래스

`hg-busybar` (`bundle.css` ‘끝을 모르는 처리 중 막대’ 묶음). React 래퍼 `BusyBar`(`packages/ui` `LoadingStates.tsx`).
