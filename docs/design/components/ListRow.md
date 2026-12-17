# ListRow

> **2026-12-17 사용자 결정 ‘목표 금액·이미 모은 금액 없애기’**: 저축·투자 줄의 진행 원(`Lead progress`)과 진행 막대는
> 쓰는 곳이 없어졌다(목표 금액이 없다). 아래 ‘진행 원’ 설명은 기록.

목록 한 줄. 설정 항목, 자산 항목, 파트너 활동에 씀.

- 소비자가 주는 것: 앞 요소(아이콘·Avatar·Toggle, 선택), 라벨, 보조 1줄(선택), 값(선택), 이동 표시(선택).
- 높이 56px 이상(위아래 `space-3` 12px, 2026-11-09 밀도: 한 줄 56px, 두 줄 64~68px), 세로 가운데 정렬. 값은 오른쪽 정렬(2026-11-16 비례 숫자, 값에 날짜·문장이 섞여 고정폭이면 ‘1 1월’처럼 벌어짐). 이름 15px 500(2026-11-09 글자 단계: 16px 400에서. 캘린더 고른 날 줄도 15px 500, 700에서), 값 15px 600, 보조 줄 13px `stone`(`body-sm`).
- (2026-11-30 F-01 종류 줄 개수는 꼬리표 대신 보조 줄 13 `stone`, 공통 기본 그대로)
- 보조 줄 둘(2026-11-17 W-21 지난 달 모아보기): 결과와 “계획한 월급 …”을 `hg-listrow__sub` 안에 줄바꿈 두 줄(각 `display: block`)로, 오른쪽 값은 그 달 모은 금액 하나. 줄 높이는 두 줄 규칙(64~68px) 그대로.
- 누르면 이동하는 줄만 화살표(`hg-chevron`)이고 줄 전체가 `button`(또는 `a`). 토글 줄은 화살표 없음.
- 여러 줄은 `hg-list`로 묶음: 흰 바탕, 1px `hairline-soft` 테두리, `radius-xl`, 행 사이 구분선 없음, 행 높이 56px 이상(2026-11-09 60px에서). 앱 틀의 맨 바깥 묶음은 옅은 그림자(`shadow-1`)를 더함(AppFrame).
- 행 앞 아이콘 칸 `Lead`(`hg-lead`, 32px 원, 2026-11-09 밀도로 40px에서): 2D 그림이 들어올 때까지 회색 빈 원(`hg-lead--slot`, `surface-alt` + 안쪽 1px `hairline-soft`, 2026-11-10. 그 전 2026-11-09는 영역 색 원 + Phosphor 아이콘). 종류는 아래 ‘Lead 종류 표’(캘린더 일정은 2026-11-24부터 core 그림 키 표, Calendar.md), 나중 그림 이름은 `data-art`(표의 아이콘 이름). UI 아이콘(캘린더 ‘+’ 추가 칸)은 `uiIcon`으로 아이콘 그대로. 목표 금액이 있는 저금 줄은 아이콘 대신 진행 원(`progress`, 아래 ‘진행 원’). 장식이라 `aria-hidden`(줄 이름과 금액이 뜻을 말함). 사진(`photo`, `hg-lead--photo`)은 지금 쓰는 곳 없음. 그림(`art`)은 **판 없이 그림만**(`hg-lead--art`, 32px, 2026-12-03 사용자 결정 “동그라미 배경은 없애”). S-11 ‘결혼한 날·결혼식’과 ‘연애를 시작한 날’은 앞 그림 없이 기본 목록 줄로 보여 줌. (2026-11-15 3차 검토 사용자 결정: 그림이 들어올 때까지 숨김, 자리도 비우지 않음)
- 사진 미리보기 `hg-thumb`(40px, `radius-md`, 잘라 채움): 경조사 선물 기록(Y-09)에서 첫 사진. 장식이라 `aria-hidden`, 사진 수는 보조 줄 “사진 3장”.

## 설정 줄

- 값 + 화살표: 오른쪽에 현재 값(`hg-listrow__value is-soft`, `slate` 400) + `hg-chevron`. 누르면 고르는 화면·BottomSheet.
- 스위치 줄: 오른쪽 Toggle(`button role="switch"` + `aria-checked`, 라벨을 `aria-labelledby`로). 줄 자체는 누르는 대상 아님, 바로 적용.
- 앞 아이콘은 20px `ink`, 보조 1줄은 지금 설정을 사실로(“월요일 오전 9시”).
- 줄만 목록(2026-11-04 F-08): `hg-list hg-list--plain`은 테두리·바탕·그림자 없이 줄만. 좌우 여백 0, 줄 높이 56px 이상(2026-11-09 64px에서), 값 17px, 보조 13px `slate`. 대형 금융 앱형 구역(StatBlock 아래)에서만.

- 잠긴 줄(`locked`, 2026-11-09): 고칠 수 없는 줄(각자 모드 파트너 월급 계획 W-01)은 꺾쇠 자리에 Phosphor `lock` 16px(`hg-listrow__lock`, `stone`). 누를 수 없음(div). 왜 잠겼는지는 목록 위 회색 한 줄로 알림(“{파트너}님 월급 계획이에요. 보기만 할 수 있어요”).

## Lead 종류 표 (2026-11-09)

2026-11-15 3차 검토부터 그림 파일이 없는 종류 자리는 그리지 않고 칸도 비운다(`Lead`가 `null`, `shownLead`). 아래 표는 종류와 나중 2D 그림(Illustrations 4·6·7번)의 짝이다. 아이콘 열은 그림 주제 이름. (2026-11-09 기록: Phosphor 아이콘 + 영역 색 원(`hg-lead--together`·`family`·`goal`·`safety`·`invest`, 원은 틴트 바탕, 아이콘은 짝 `*-ink`). 영역 색이 없는 종류는 회색 원(`surface-alt` + `ink-2`).) 한 종류 = 아이콘 하나, 표는 코드 한 곳(`packages/ui/src/components/lead-kinds.ts`, `leadOf(묶음, 종류)`)에만 두고 화면은 그 표로만 그림. 새 종류는 표에 한 줄 더하고 여기도 고침. 모르는 종류는 묶음의 기본(맨 아래 ‘모를 때’).

| 묶음 | 종류 | 아이콘 | 영역 색 | 쓰는 곳 |
| --- | --- | --- | --- | --- |
| 월급 줄 `line` | 저금(`saving`) | `piggy-bank` | `goal` | W-02(목표 금액이 있으면 진행 원), W-01 ‘저축·투자’ 묶음 줄(2026-11-18 옛 W-13 합침, ReceiptCard 줄 + 진행 막대), 같이 모으기 묶음 줄은 GoalRow |
| | 고정지출(`fixed`) | `receipt` | `safety` | W-02 |
| | 생활비(`living`) | `shopping-cart` | `together` | 〃 |
| | 용돈(`allowance`) | `coins` | 회색 | 〃 |
| | 직접 추가(`custom`, 모를 때) | `wallet` | 회색 | 〃 |
| 자산 `asset` | 현금성(`cash`) | `wallet` | `safety` | F-02 묶음 줄(F-01 빈 상태 타일은 2026-11-29 칩 표로 바꿔 없앰) |
| | 예금·적금(`deposit`) | `vault` | `safety` | 〃 |
| | 청약(`subscription`) | `house` | `invest` | 〃 |
| | 투자(`invest`) | `chart-line-up` | `invest` | 〃 |
| | 연금(`pension`) | `umbrella` | `safety` | 〃 |
| | 저축성 보험(`insurance`) | `shield-check` | `safety` | 〃 |
| | 부동산(`real_estate`) | `buildings` | `invest` | 〃 |
| | 기타(`etc`, 모를 때) | `car` | 회색 | 〃 |
| 부채 `asset`(부채는 모두 회색) | 주택(`housing_loan`) | `house` | 회색 | 〃 |
| | 신용(`credit`) | `credit-card` | 회색 | 〃 |
| | 할부(`installment`) | `shopping-bag` | 회색 | 〃 |
| | 학자금(`student`) | `graduation-cap` | 회색 | 〃 |
| | 기타 대출(`other_loan`) | `hand-coins` | 회색 | 〃 |
| | 개인 간(`personal`) | `handshake` | 회색 | 〃 |
| 자산 요약 `summary` | 자산(`assets`) | `wallet` | `invest` | (2026-11-30 F-01 한 장 목록으로 쓰지 않음) |
| | 부채(`debts`) | `bank` | 회색 | 〃 |
| | 예상 순자산(`expected`) | `chart-line-up` | `invest` | 〃 |
| 캘린더(금융 일정·경조사, 2026-11-24 K안) | — | 이 표에 없음 | — | 줄 앞 그림은 그림 키(경조사 12개 + 금융 일정 고정 4개)로 그림 파일을 보여 줌. 키 표는 core `rules/calendar-view.ts` 한 곳, 목록은 Illustrations.md 10번. Phosphor 아이콘·영역 색 원은 쓰지 않음(그림이 없으면 앞 칸 없음) |
| 알림 `noti`(기획서 14 ‘아이콘’ 이름) | `gift`, `heart` | `gift`, `heart` | `together` | N-01, N-02(32px 원 `hg-noti__icon`, 16px 아이콘. 2026-11-20 알림 줄 앞 칸은 사람 원 포함 모두 비움, 종류별 그림이 생기면 이 표로 다시 채움) |
| | `calendar-check`, `clipboard-text` | `calendar-check` | `safety` | 〃 |
| | `receipt` | `receipt` | `safety` | 〃 |
| | `wallet` | `money` | `invest` | 〃 |
| | `house` | `house` | `invest` | 〃 |
| | `piggy-bank`, `trophy` | `piggy-bank`, `trophy` | `goal` | 〃 |
| | `shield-check`, `shield-warning`, `user-plus`, `user-minus`, `envelope-simple`(→ `envelope`), `chat-circle-text`, `megaphone`, `bell`(모를 때) | 같은 이름 | 회색 | 〃 |

- ~~‘+ 추가’ 같은 동작 줄은 `Lead icon="plus"`(회색 원, Y-04는 점선 원 `hg-cal__add`)~~ → 2026-11-27 ‘버튼·색 정리’ 사용자 결정 4: ‘+ … 추가’는 ListRow가 아니라 `AddRow` 한 모양(AddRow.md). 종류 표에 넣지 않음.
- 묶음 타일(`hg-pick--tiles`) 안의 Lead는 48px 원 + 24px 아이콘(타일이라 밀도 대상 아님). Meter 머리 Lead도 48px 그대로.

## 진행 원 (2026-11-09)

- `Lead progress={0~100}`: 목표 금액이 있는 저금 줄(체크리스트 W-02)의 앞 칸. 저금 아이콘 대신 앞 칸과 같은 32px 고리(`hg-lead--ring`, 2026-11-09 밀도): 굵기 `space-1`, 빈 둘레 `surface-alt`(조용한 바탕), 채움 `accent-app` 브랜드 오렌지(2026-11-09 브랜드 색 규칙, `goal`·`goal-ink`에서 바꿈), 가운데는 비움(다크 모드는 토큰이 바꿈).
- 값 = core `savingBar`(모은 금액 × 100 ÷ 목표 금액, 내림 정수 %, 100 상한, 모은 금액이 있으면 최소 2%). 정수만 받고 0~100으로 자름.
- 장식(`aria-hidden`). 진행은 보조 줄 “27,000,000원 / 150,000,000원”이 글자로 말함. 그래서 이 줄들에는 이름 아래 얇은 막대를 두지 않음(줄 높이가 다른 줄과 같음).
- 목표 금액이 없는 저금 줄은 저금통 아이콘(`goal` 원).
- 진행 원을 쓰지 않는 곳: % 숫자와 막대가 줄의 주인공인 GoalRow(같이 모으기 묶음 줄)는 저금통 아이콘 + 막대 그대로, 저금 항목 상세(W-10)는 큰 막대 그대로. 묶음 머리의 “2/4” 원은 Ring(따로).
- 묶음 `List`(`hg-list`)에 이름(`label`)을 주면 `role="group"` + `aria-label`(2026-11-11 QA 3구간 S3-23: 역할 없는 div의 aria-label은 axe aria-prohibited-attr).

## 자동 표시 (2026-11-13, ADR 0009)

월급 계획·확인 목록의 자동 줄(‘은행에서 자동으로 보내요’를 켠 줄)에 붙는 작은 알약. W-01 영수증 줄, W-02 자동 묶음 줄, W-01d 목록. 기획 → 20 ‘월급 탭 v2.2’. 클래스는 2026-11-13 PR 9에서 `bundle.css`에 더함.

- 알약(`hg-autopill`): 금액 왼쪽(영수증) 또는 이름 아래 보조 줄 자리(W-02). 바탕 `plate`, 글자 `ink-2` 12px 600, 높이 18px, 안쪽 가로 6px, `radius-full`. Phosphor `arrows-clockwise` 12px 앞 아이콘(장식)
- 문구 상태: 나가는 날 전 “자동 26일” / 월급날이면 “자동 월급날” / 나가는 날 뒤 체크됨 “자동 확인” / 사람이 바꿈 “건너뜀” 또는 다른 금액(알약 대신 보조 줄) [모두 확인 필요]
- 오렌지·파랑 쓰지 않음(상태 표시라 회색). 체크 칸(`hg-check`)은 자동 확인된 뒤에도 같은 체크 모양(오렌지 원, 그래픽 예외 그대로)
- 화면 읽기: 줄 이름 뒤에 “자동, 26일에 나가요” / “자동으로 확인했어요” [확인 필요]
- React(2026-11-13 PR 9): `AutoPill`(`text`), `TransferRow` `auto`(알약 글자, 이름 아래 보조 줄 자리), 영수증 `ReceiptLine` `auto`(금액 왼쪽, `hg-receipt__autocol`)·`note`(이름 아래 회색 한 줄 `hg-receipt__note`, 보내기 줄 “월급 − 용돈”). 글자는 앱이 정함(W-02 “자동 26일”·“자동 월급날”·“자동 확인”, W-01 “자동 26일”·“자동 월급날”·“자동 말일”)

- 2026-11-19 W-02 새 구조: 월급 체크 W-02 줄은 줄 앞 칸·알약·진행 원 없이 이름 + 종류 한 줄(보조 줄에 “자동으로 나가요”가 알약 `hg-autopill` 대신 글자) + 금액 + 상태 줄(점·✓·–, TransferRow `status`, → TransferRow.md, 2026-11-23). 위 ‘Lead 종류 표’의 W-02 칸과 ‘자동 표시’ 알약의 W-02 자리는 W-02에서 쓰지 않음(W-01 영수증 줄 알약은 그대로).
- 바탕 기준 2026-11-23(`.hg-page`·`.hg-hub`·`.hg-planstage` 안): 이름 17px 400, 보조 13px 400 `stone`(한 줄까지), 값 17px 700(`soft`이면 15px 400 `slate`, 정보 줄·W-10 ‘기한’ 등), 값과 › 사이 12px, 오른쪽 표시는 12px 칸. 높이 56 이상, 위아래 12. 흰 화면 좌우 24, 카드 테두리 없음(구역은 구분선 하나 또는 8px `surface-alt` 띠). `soft` 속성이 값 모양을 바꿈.

## 강약 기준 적용 1차 ‘공통’ (2026-11-27 사용자 결정)

- `soft`(값 15px 400 `slate`): 설정·상태 글자 값(“연결됨”, “푸시 알림 켜짐”, “저축·투자만 보여 주기”, “0/4”, “결혼했어요”, 날짜, 버전, 방해 금지 시간, 휴지통 개수 …). 설정 화면(S-10~S-20)은 금액이 주인공인 값(S-11 ‘내 월급’, 파트너 월급)만 17px 700 그대로. `SheetSelect` 줄은 늘 `soft`.
- `nav`(`hg-listrow--nav`, 이동만 하는 줄, DESIGN.md ‘강약 기준’ 2번): 값 없이 ›만 있는 줄은 이름 15px 400 `ink-2`, 줄 높이 56 그대로, 보조 줄(13)이 있으면 그대로(S-10 ‘데이터’). 첫 적용 설정(S-10 도움말·위젯·데이터, 웹의 보안·가이드 모아보기·앱 정보, S-11 ‘월급 계획 열기’, S-12 활동 기록·연결 끊기·코드가 있어요·새로 초대하기, S-15 PIN 바꾸기, S-18 계정 삭제, S-19·S-20 약관·문의 줄). 값이 기기에 따라 있다 없다 하는 줄은 값이 없을 때만 `nav`. 동작 줄(로그아웃)·보기만 줄은 기본 그대로. 다른 화면 이동 줄(Y-04 ‘선물 기록 ›’ 등)은 구역별 PR에서.

## 스위치 줄 높이, 보조 두 줄 (2026-11-24 구역 5)

- Toggle 줄은 높이 56 이상, 위아래 `space-2`. 설명이 두 줄이면 줄 높이가 늘어난다(S-14 알림 종류). 카드 제목(“알림 종류”, 2026-11-27부터 15/700 `hg-sechead__title`)과 첫 줄 사이 12.
- 켜기·끄기 줄 아래 보조 한 줄은 `help`(S-15 꺼져 있을 때 “열 때 PIN 6자리를 물어요”).
