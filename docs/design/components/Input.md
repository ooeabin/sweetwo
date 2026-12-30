# Input

글자 입력 칸과 금액 입력. 질문 화면의 금액은 `hg-amount`(큰 숫자 + 밑줄), 그 밖의 글자는 `hg-input`(높이 52px, 버튼과 같음). FormScreen 밖에서 같은 밑줄 모양이 필요하면(Y-05 메모) `hg-input--line`(2026-11-24 구역 4).

- 소비자가 주는 것: 값, 자리표시, 도움말 1줄, 오류 문구.
- 금액: 원 단위로 받고 아래 `hg-help`에 만 원 읽기(“3,120,000원”). 쉼표 자동. 칸 안 단위 “원”은 숫자에 붙임(2px).
- 금액 아닌 숫자도 같은 밑줄 칸(2026-12-29, F-04 금리·납입 회차 시트): `hg-amountin` > `hg-amount` > `input.hg-amount__value`(숫자 왼쪽, 28) + `hg-amount__unit`(오른쪽 고정, “%”·“회”). 제목은 시트 머리 한 번만 보이고 칸 이름표는 `hg-sr`로 숨겨 읽기 프로그램만 읽음. 오류는 칸 `is-error`(밑줄 `danger`) + 아래 `hg-help is-error`(`aria-describedby`로 연결). 월 납입액 금액 칸(AmountInput `embedded`)과 같은 줄 높이·밑줄.
- 자리표시는 `stone`.
- 오류: 칸에 `is-error`, 도움말에 `is-error` + 고치는 방법(“0원보다 큰 금액을 넣어 주세요”).
- 늘 보이는 도움말(`Field note`, 2026-12-30 S-11b): 오류가 나도 사라지면 안 되는 안내는 `help` 대신 `note`. 오류 줄 아래에 `hg-help`(13 `stone`) 한 줄로 남고, 칸 `aria-describedby`가 오류 → 안내 순서로 둘 다 읽음.
- 포커스는 2px `ink` 테두리(검색 칸도 같음). 키보드 포커스 링은 `focus-ring`(`ink`, 2026-11-09). 입력 칸 테두리에 오렌지는 오류 빨강과 헷갈려 쓰지 않음.
- 오류 입력 칸은 선 하나(2026-11-25 사용자 결정): 빨간 `danger` 테두리 한 줄(1px)뿐이고, 포커스여도 ink 링을 겹쳐 그리지 않으며 빨간 선이 포커스 표시를 겸함(포커스 중에는 포커스 링과 같은 2px). `hg-input`·밑줄 칸(FormScreen)·날짜 칸·코드 칸·PaydayPicker 직접 입력하기 칸 모두 같음.
- 여러 칸을 나란히 둘 때는 `hg-fields`(위쪽 정렬, 같은 너비)로 묶고 칸마다 라벨 `hg-field__label`·도움말 자리를 같게 둠.
- 여러 줄 글자(2026-11-17, `Textarea`, `hg-input hg-textarea`): 입력 칸과 같은 테두리·포커스, 크기 조절 손잡이 없음(`resize: none`). 글이 늘면 높이가 따라 커지고(`Textarea`가 맞춤) 120px부터(어드민 96px) 최대 320px(어드민 240px)까지, 넘으면 안에서 스크롤. 사용자 앱 문의 내용(S-19a)도 같은 `Textarea`. 라벨·도움말 자리는 `Field`와 같음. 어드민 공지 내용(AD-10), 문의 답변(AD-06), 정기 검토 메모(AD-18).
- 어드민 칸은 모두 `Field`·`Textarea`·`Select`·`DatePicker`(2026-11-17, 브라우저 기본 select·date·number·checkbox를 쓰지 않음). 숫자만 받는 칸(가입 주차)은 `type="number"`(브라우저 위아래 화살표) 대신 글자 칸 + `inputmode="numeric"`, 숫자 아닌 글자는 지움. 꺼진 칸은 `surface-sunk` 바탕 + `muted` 글자(어드민).
