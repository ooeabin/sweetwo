# Icons

Phosphor 아이콘(MIT 라이선스) 91개(2026-11-13 `arrows-clockwise`, 2026-11-09 `list` 더함, `Icon`의 `IconName`). 굵은 둥근 선(bold)과 채운 모양(fill)이 짝으로 있음. 256 격자, 둥근 끝. 파일 색은 `ink`(#1c1b19) 한 가지.

- 기본은 굵은 선(`<이름>.svg`). 채운 모양(`<이름>-fill.svg`)은 지금 선택된 자리에만: 사이드바 현재 메뉴, 켜진 상태를 보여 줄 때(`is-filled`). 하단 독은 2026-11-09 없앰(좁은 창은 홈 머리 ☰ 메뉴 서랍).
- 화면에서는 `hg-ico`(CSS mask, bundle.css에 SVG를 data URI로 넣어 둠)로 써서 글자 색을 따라가게 함. 현재 메뉴 안에서는 자동으로 채운 모양으로 바뀜. 파일은 원본 보관용.
- 크기 16(표 안, 배지 옆), 20(목록, 버튼 안), 24(사이드바), 22(좁은 창 머리와 메뉴 서랍 머리).
- 색은 글자색 그대로(`ink`, `slate`, `stone`). 브랜드 오렌지, 영역색으로 칠하지 않음. 예외: 줄 앞 칸(Lead)과 알림 아이콘 원은 영역 색 원 위 짝 글자색(`*-ink`, 2026-11-09, ListRow ‘Lead 종류 표’).
- 줄 앞 종류 아이콘(2026-11-09): 줄 앞 칸은 2D 그림 대신 이 세트로 확정. 종류와 아이콘의 짝은 `packages/ui/src/components/lead-kinds.ts` 한 곳.
- 아이콘만으로 뜻을 전하지 않음: 라벨 또는 `aria-label`을 같이 둠.
- 예외(2026-11-26 ‘머리 B안’): 뒤로 버튼(`hg-back`) 안의 `chevron-left`만 Regular 선(`bundle.css`가 `--ico`를 덮음). 머리 꺾쇠를 가볍게.
- 필요한 아이콘이 여기 없으면 같은 Phosphor 세트에서 bold와 fill을 함께 추가. 새 아이콘은 클래스 이름을 Phosphor 이름 그대로 씀.
- 클래스 이름은 지금 것을 그대로 씀(바꾸지 않음). 아래 표가 클래스와 Phosphor 원래 이름의 짝.
- 뒤로는 모든 화면 `chevron-left`(꺾쇠 <). `arrow-left`는 뒤로에 쓰지 않음. 화면 모드는 `sun`, `moon`.
- `apple-logo`는 웹사이트 App Store 버튼에만. 브랜드 로고라 모양을 바꾸지 않음. `windows-logo`는 데스크톱 다운로드와 함께 없앰(2026-11-10, ADR 0008).
- 빈 상태, 카테고리, 축하 같은 큰 자리 그림은 이 아이콘이 아니라 실사 제품 사진(README ‘그림’ 장).

## 클래스와 Phosphor 이름

| 클래스 | Phosphor 이름 | 새로 쓰는 곳 |
| --- | --- | --- |
| `hg-ico--apple-logo` | `apple-logo` | 웹사이트 App Store 버튼 |
| `hg-ico--arrow-left` | `arrow-left` |  |
| `hg-ico--arrow-right` | `arrow-right` |  |
| `hg-ico--arrows-clockwise` | `arrows-clockwise` | 2026-11-13 자동 줄 알약(ListRow ‘자동 표시’ hg-autopill) |
| `hg-ico--bell` | `bell` |  |
| `hg-ico--calendar` | `calendar-blank` |  |
| `hg-ico--camera` | `camera` |  |
| `hg-ico--check` | `check` |  |
| `hg-ico--chevron-down` | `caret-down` |  |
| `hg-ico--chevron-left` | `caret-left` |  |
| `hg-ico--chevron-right` | `caret-right` |  |
| `hg-ico--chevron-up` | `caret-up` |  |
| `hg-ico--circle-alert` | `warning-circle` |  |
| `hg-ico--circle-help` | `question` |  |
| `hg-ico--copy` | `copy` |  |
| `hg-ico--delete` | `backspace` |  |
| `hg-ico--dots-six-vertical` | `dots-six-vertical` | 순서 바꾸기 손잡이(ReorderList) |
| `hg-ico--arrows-down-up` | `arrows-down-up` | W-01 아래 ‘순서 바꾸기’ 버튼 앞(2026-12-17 사용자 결정 “공유하기처럼 어울리는 아이콘”) |
| `hg-ico--download` | `download` | 웹사이트 다운로드 버튼 |
| `hg-ico--ellipsis` | `dots-three` |  |
| `hg-ico--envelope` | `envelope` | 문의 메일, 이메일 |
| `hg-ico--eye` | `eye` |  |
| `hg-ico--eye-off` | `eye-slash` |  |
| `hg-ico--fingerprint` | `fingerprint` | Touch ID, 지문으로 풀기 |
| `hg-ico--scan-smiley` | `scan-smiley` | Face ID로 풀기, Face ID 켜기(A-06) |
| `hg-ico--flag-pennant` | `flag-pennant` | 직접 만든 목표의 회색 기본 그림 |
| `hg-ico--gift` | `gift` |  |
| `hg-ico--house` | `house` |  |
| `hg-ico--image` | `image` |  |
| `hg-ico--info` | `info` |  |
| `hg-ico--link` | `link` | 초대 링크, 링크 복사 |
| `hg-ico--list` | `list` | 2026-11-09 좁은 창 홈 머리 메뉴(☰) 버튼 → Drawer |
| `hg-ico--list-filter` | `funnel-simple` |  |
| `hg-ico--loader-circle` | `circle-notch` |  |
| `hg-ico--lock` | `lock` |  |
| `hg-ico--minus` | `minus` |  |
| `hg-ico--minus-circle` | `minus-circle` | W-01 편집 모드 항목 지우기(2026-11-23) |
| `hg-ico--moon` | `moon` |  |
| `hg-ico--paperclip` | `paperclip` | 파일 첨부(FileAttach) |
| `hg-ico--pencil` | `pencil-simple` |  |
| `hg-ico--piggy-bank` | `piggy-bank` |  |
| `hg-ico--plus` | `plus` |  |
| `hg-ico--search` | `magnifying-glass` |  |
| `hg-ico--settings` | `gear-six` |  |
| `hg-ico--shield-check` | `shield-check` | 웹사이트 안심 4가지, 보안 안내 |
| `hg-ico--sun` | `sun` |  |
| `hg-ico--target` | `target` |  |
| `hg-ico--trash-2` | `trash` |  |
| `hg-ico--trending-up` | `trend-up` |  |
| `hg-ico--undo-2` | `arrow-u-up-left` |  |
| `hg-ico--user` | `user` |  |
| `hg-ico--wallet` | `wallet` |  |
| `hg-ico--x` | `x` |  |
| `hg-ico--hand-coins` | `hand-coins` | 월급 탭(사이드바, 하단 독. 2026-11-09 채운 모양 추가), 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--bank` | `bank` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--truck` | `truck` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--couch` | `couch` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--buildings` | `buildings` | 자산 묶음 부동산(F-03a, F-01 빈 상태, 2026-11-04) |
| `hg-ico--baby` | `baby` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--graduation-cap` | `graduation-cap` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--users-three` | `users-three` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--paw-print` | `paw-print` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--airplane-tilt` | `airplane-tilt` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--heart` | `heart` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--shopping-bag` | `shopping-bag` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--palette` | `palette` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--car` | `car` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--wrench` | `wrench` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--calendar-check` | `calendar-check` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--plant` | `plant` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--coins` | `coins` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--diamond` | `diamond` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--first-aid-kit` | `first-aid-kit` | 목표 카드 아이콘(그림이 없을 때, GoalPick) |
| `hg-ico--receipt` | `receipt` | 줄 앞 칸(Lead, 2026-11-09): 고정지출 줄, 연말정산 알림 |
| `hg-ico--shopping-cart` | `shopping-cart` | 줄 앞 칸(Lead, 2026-11-09): 생활비 줄 |
| `hg-ico--vault` | `vault` | 줄 앞 칸(Lead, 2026-11-09): 자산 예금·적금 |
| `hg-ico--chart-line-up` | `chart-line-up` | 줄 앞 칸(Lead, 2026-11-09): 자산 투자, 예상 순자산 |
| `hg-ico--umbrella` | `umbrella` | 줄 앞 칸(Lead, 2026-11-09): 자산 연금 |
| `hg-ico--credit-card` | `credit-card` | 줄 앞 칸(Lead, 2026-11-09): 부채 신용 |
| `hg-ico--handshake` | `handshake` | 줄 앞 칸(Lead, 2026-11-09): 부채 개인 간 |
| `hg-ico--money` | `money` | 줄 앞 칸(Lead, 2026-11-09): 월급날(금융 일정, 알림) |
| `hg-ico--hourglass` | `hourglass` | 줄 앞 칸(Lead, 2026-11-09): 만기(금융 일정) |
| `hg-ico--cake` | `cake` | 줄 앞 칸(Lead, 2026-11-09): 경조사 생일 |
| `hg-ico--moon-stars` | `moon-stars` | 줄 앞 칸(Lead, 2026-11-09): 경조사 명절 |
| `hg-ico--flower-tulip` | `flower-tulip` | 줄 앞 칸(Lead, 2026-11-09): 경조사 어버이날 |
| `hg-ico--confetti` | `confetti` | 줄 앞 칸(Lead, 2026-11-09): 경조사 양가 행사 |
| `hg-ico--trophy` | `trophy` | 줄 앞 칸(Lead, 2026-11-09): 목표 금액 달성 알림 |
| `hg-ico--user-plus` | `user-plus` | 줄 앞 칸(Lead, 2026-11-09): 초대 알림 |
| `hg-ico--user-minus` | `user-minus` | 줄 앞 칸(Lead, 2026-11-09): 계정 삭제·연결 해제 알림 |
| `hg-ico--chat-circle-text` | `chat-circle-text` | 줄 앞 칸(Lead, 2026-11-09): 문의 답변 알림 |
| `hg-ico--megaphone` | `megaphone` | 줄 앞 칸(Lead, 2026-11-09): 공지·약관 알림 |
| `hg-ico--shield-warning` | `shield-warning` | 줄 앞 칸(Lead, 2026-11-09): 새 기기 로그인 알림 |
