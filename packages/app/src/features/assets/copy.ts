// 자산 관리 문구(docs/spec/23-assets.md F-01~F-04). 기획서 “ ” 안 문장을 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
export const copy = {
  // 충돌 선택(13 공통 상태 11번)
  conflictQ: '어느 쪽으로 할까요?',
  conflictBody: (partner: string) => `${partner}님이 방금 이 값을 바꿨어요`,
  conflictMine: '내 값',
  conflictTheirs: (partner: string) => `${partner}님 값`,
  title: '자산 관리',
  add: '+ 추가',
  retry: '다시 시도',
  loadFailed: '잠시 문제가 생겼어요. 다시 시도해 주세요',
  back: '뒤로',

  // 2026-11-03 F-01 다시 짬 [확인 필요]
  ourNetWorth: '순자산',
  lastMonth: '지난달보다',
  grew: '늘었어요',
  shrank: '줄었어요',
  monthly: '달마다 순자산', // F-01 막대 화면 읽기 이름
  // 2026-11-30 ‘A안 한 장 목록’(23 F-01) [확인 필요]
  groupCount: (n: number) => `${n}개`, // 종류 줄 이름 뒤 개수 꼬리표
  gainIncl: (amount: string) => `안 판 수익 ${amount} 포함`,
  assetsLabel: '자산',
  debtsLabel: '부채',
  expectedName: '예상 순자산',

  // 2026-12-20 ‘폴더’ 재구성(23 F-01 폴더 홈·F-02 폴더 열기): F-01에 큰 폴더 카드 둘(자산/부채) → F-02 그 side
  // 폴더 카드 화면 읽기 이름(2026-12-22: 폴더 안 숫자는 그림이라 파일 수를 이름으로 함께 읽어 준다)
  folderOpen: (name: string, n?: number) =>
    n === undefined ? `${name} 폴더 열기` : `${name} 폴더 열기, 파일 ${n}개`,
  // 목록 보기 묶음 요약 바의 파일 수(2026-12-23 ‘카카오뱅크 내 계좌’ 레퍼런스: 이름 옆 “2개”)
  folderCount: (n: number) => `${n}개`,
  addFileRow: '파일 추가',
  // 2026-12-22 사용자 결정 ‘추가 흐름 정리’(“추가·삭제·수정이 헷갈린다”): 입구 이름은 **하는 일 그대로** 하나로 —
  // 폴더 홈에서도 ‘폴더 추가’가 아니라 ‘자산 추가’·‘부채 추가’다(눌러서 생기는 것은 파일 하나이고,
  // 폴더는 고른 종류에 따라 저절로 생긴다). 예전 ‘폴더 추가’는 같은 화면인데 이름만 달라 헷갈렸다
  addSideRow: (side: 'asset' | 'debt') => (side === 'asset' ? '자산 추가' : '부채 추가'),
  // 1단계 질문 아래 한 줄: 폴더가 어디서 오는지 알려 준다
  folderAutoHelp: '고른 종류에 맞는 폴더가 자동으로 만들어져요',
  // 2026-12-21 사용자 결정 “이번 달 체크와 동일하게 자산 관리도 이렇게 나눠 주자”(W-02 누구 몫 칩과 같은 모양)
  whoQ: '누구 것을 볼까요?',
  // 2026-12-22 사용자 결정 ‘전체 탭 없애고 리스트 보기 버튼’
  viewList: '목록으로 보기',
  viewFolder: '폴더로 보기',
  // 비어 있는 쪽 안내(2026-12-21 사용자 결정 “파트너만 비어 있는 부분 문구 넣어 주고 가운데 정렬”)
  sideEmptyPartner: (name: string, side: 'asset' | 'debt') =>
    side === 'asset' ? `${name}님이 입력한 자산이 없어요` : `${name}님이 입력한 부채가 없어요`,
  // 2026-12-21 사용자 결정 “폴더 삭제 가능해야 함”: 폴더를 지우면 그 안 내 파일이 모두 휴지통으로 간다
  folderRemove: '폴더 지우기',
  // 2026-12-22 ‘추가 흐름 정리’: 폴더를 지우면 그 안 파일이 모두 사라진다는 것을 확인창 제목에 그대로 쓴다
  folderRemoveName: (name: string, n: number) => `${name} 폴더의 파일 ${n}개`,
  folderName: (name: string) => `${name} 폴더`,
  folderRemoved: (name: string) => `${name} 폴더를 휴지통으로 옮겼어요`, // 폴더 안 ‘+ 파일 추가’(F-02). 추가하는 자리는 폴더(묶음)라 ‘파일’

  // F-03 칩 표(23 ‘자산·부채 칩 표’, 2026-11-30 빈 상태 칩은 F-03 안으로): 이름은 core 표, 여기는 묶음 제목과 끝 칩만
  chipTopTitle: '자주 쓰는 것', // [확인 필요] 지출 W-01e와 같은 말
  firstChipPick: '직접 고르기',
  chipGroupLabel: { asset: '자산 종류', debt: '부채 종류' }, // [확인 필요] 화면 읽기용(칩 묶음 전체)
  partnerWrote: (name: string) =>
    `${name}님이 자산을 입력했어요. 내 것도 입력하면 우리 둘 순자산이 보여요`,

  // F-02
  // 2026-11-09 F-02 목록 끝 추가 줄(+ 아이콘이 글자 앞 ‘+’를 대신) [확인 필요]
  addAssetRow: '자산 추가',
  addDebtRow: '부채 추가',
  joint: '공동', // 공동 명의 이름표(2026-12-01 사용자 결정: 자산 명의는 ‘공동’ 그대로, ‘반반’은 월급 줄 주인만)
  // 2026-11-13 ‘금액만 보여 주기’ → ‘총액만 보여 주기’(ADR 0009, 23 F-03e·F-04 2번·F-02 8번)
  // 2026-12-22 ‘공개 범위 기능 없애자’ 뒤에도 남는 말: 예전에 ‘총액만’으로 들어온 파트너 합계 줄 알약
  partnerPill: '총액만', // [확인 필요]
  partnerSum: (name: string, side: string, n: number) => `${name}님 ${side} ${n}개`,
  checkAmount: '금액이 맞나요?',
  updated: (date: string) => `${date} 수정`, // [확인 필요]
  sortLabel: '정렬', // [확인 필요] 화면 읽기용
  // 2026-12-22 사용자 결정 ‘템플릿 문구와 맞추기’: ‘명의’ → ‘누구 몫’
  sorts: { name: '이름', owner: '누구 몫', amount: '금액', updated: '수정일' },
  // 정렬 버튼·시트(2026-11-24) [확인 필요]. 고른 것을 다시 고르면 반대로(시트에서 방향을 보조 줄로)
  sortName: { name: '이름순', owner: '누구 몫순', amount: '금액순', updated: '수정일순' },
  sortHow: {
    name: { asc: '가나다순', desc: '가나다 거꾸로' },
    owner: { asc: '가나다순', desc: '가나다 거꾸로' },
    amount: { asc: '작은 금액부터', desc: '큰 금액부터' },
    updated: { asc: '오래된 순', desc: '최근 순' },
  },
  sortDir: (name: string, asc: boolean) => `${name}, ${asc ? '오름차순' : '내림차순'}`, // [확인 필요] 화면 읽기용
  investGainLabel: '안 판 수익', // 23 F-02 9번 투자 묶음 줄 이름(2026-11-04, 투자 비중 줄 없앰. F-04 7번과 같은 말)
  investGain: (amount: string, pct: number | null) =>
    pct === null ? amount : `${amount}(${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%)`,

  // F-03
  addTitle: '무엇을 추가할까요?', // [확인 필요] 화면 목록의 이름
  sideLabel: '자산·부채', // [확인 필요] 화면 읽기용
  groupLabel: '묶음', // [확인 필요] 화면 읽기용
  nameTitle: '이름을 정해주세요',
  amountAsset: '현재 금액은 얼마예요?',
  amountDebt: '남은 대출금은 얼마예요?',
  ownerTitle: '누구 명의예요?',
  /** 내 닉네임이 없을 때 내 명의 이름(2026-12-01부터 고르기는 내 닉네임) */
  ownerMe: '나',
  // F-03e v2.2(2026-11-13): 미리 고른 값 없음, 처음 고른 값이 내 새 항목 기본값
  visOptions: { all: '모두 보여 주기', sum: '총액만 보여 주기', private: '숨기기' }, // [확인 필요]
  // 숨기기는 파트너에게만 안 보임, 내 순자산에는 더함(2026-11-13 H3) [확인 필요]
  visSubs: { sum: '항목은 안 보이고 총액에만 더해요', private: '파트너에게는 총액에도 안 더해요' },
  next: '다음',
  save: '추가하기', // [확인 필요]
  sameName: '같은 이름이 있어요. 그래도 추가할까요?',
  addedUp: (amount: string) => `추가했어요. 순자산이 ${amount} 늘었어요`,
  addedDown: (amount: string) => `추가했어요. 순자산이 ${amount} 줄었어요`, // [확인 필요] 부채

  estimatedTag: '추정', // F-03 6번 ‘잘 모르겠어요’ 알약

  // F-03 한 화면(FormScreen, 2026-11-24) [확인 필요]
  formTitle: { asset: '자산 추가', debt: '부채 추가' },
  formWhat: '무엇을',
  formAsk: '얼마 입력할까요?',
  // 2026-12-29 사용자 결정: F-02 ‘+ 파일 추가’ 시트의 금액 단계 제목은 고른 칩 이름(직접 입력은 입력한 이름) + ‘ 금액’
  fileAmountTitle: (name: string) => `${name} 금액`,
  // 2026-12-22 사용자 결정 ‘추가·빼기 로직’: 파일을 누르면 더할지 뺄지 먼저 묻는다(수정은 상세에서만)
  // 2026-12-22 사용자 결정 ‘늘었어요 / 줄었어요’: 자산은 저절로 변하는 것이라 사용자의 대답처럼 적는다
  addMoney: '늘었어요',
  subMoney: '줄었어요',
  moreDetail: '상세 보기',
  // 2026-12-22 사용자 결정 ‘템플릿에서 쓰는 문구와 맞춰 주고’: 자산 ‘명의’도 월급 줄과 같은 ‘누구 몫’으로
  ownerQ: '누구 몫이에요?',
  ownerTogether: '같이',
  ownerMeFallback: '나',
  fileRemove: '파일 지우기', // 2026-12-22 사용자 결정 ‘상세 보기 / 파일 지우기’
  // 2026-12-22 사용자 결정 ‘상세 제일 아래에 숨기기’: 파일 하나만 파트너에게 숨긴다(기본 꺼짐)
  hideLabel: '파트너에게 숨기기',
  hiddenTag: '숨김',
  addAsk: '얼마나 늘었어요?',
  subAsk: '얼마나 줄었어요?',
  subTooMuch: '지금 금액보다 많아요',
  // 2026-12-29 사용자 결정 ‘변경 후 잔액 줄’: 키패드 아래 회색 “2,000,000원 → 2,500,000원” 대신
  // 빠른 금액 칩 아래·키패드 위 한 줄(왼쪽 이름표 + 오른쪽 바뀐 뒤 금액)
  nextLabel: '변경 후 잔액',
  // 2026-12-21 사용자 결정 ‘파일 먼저 만들기’: F-03은 금액을 묻지 않아 머리 문장도 바뀐다
  formAddAsk: '추가할까요?',
  // 2026-12-22 ‘추가 흐름 정리’로 파일을 만들면 바로 금액 화면이 열려 이 Toast는 없앴다(쓰는 곳 없음)
  amountEmpty: '금액 넣기', // 0원 파일 꼬리표(폴더 안에서 아직 금액이 없는 파일)
  rename: '이름 바꾸기',
  renameTitle: '이름을 바꿀까요?',
  formVerb: '입력할까요?',
  formKindQ: '종류',
  // 2026-12-21 사용자 결정 ‘대분류 = 폴더, 소분류 = 파일’ + 같은 날 “폴더 추가를 누르면 어떤 폴더에 추가할지가
  // 아니라 어떤 폴더를 추가할지 골라야지”: 1단계는 **만들 폴더**를 고르는 것이다
  folderQ: '어떤 폴더를 추가할까요?',
  fileQ: '어떤 파일을 추가할까요?',
  formNameQ: '이름',
  formAmountQ: { asset: '지금 금액', debt: '남은 금액' },
  formAmountKeypad: { asset: '지금 금액', debt: '남은 금액' },
  formOwnerQ: '누구 명의예요?',
  formVisFold: '파트너에게 보이기',
  foldPick: '정하기',
  foldMaturity: '만기일',
  foldContract: '계약 만기일',
  foldCount: '납입 회차',
  foldPayment: '월 납입액',
  foldRepay: '매달 갚는 금액',
  foldRate: '금리',
  foldClear: (name: string) => `${name} 지우기`,
  close: '닫기',
  // 2026-12-28 사용자 결정 ‘확인 버튼 옆에 이전 버튼’
  prev: '이전',
  ok: '확인',

  // F-03f~i
  later: '나중에 할게요',
  maturity: '만기일은 언제예요?',
  contractEnd: '계약 만기일은요?',
  paidCount: '지금까지 몇 번 넣었어요?',
  paidCountUnit: '회', // [확인 필요]
  rateUnit: '%', // F-04 금리 시트 칸 오른쪽 단위(2026-12-29)
  payment: '매달 얼마씩 넣어요?',
  repayment: '매달 얼마씩 갚아요?',
  rate: '금리는 몇 %예요?',

  // F-04b 팔았어요 한 화면(FormScreen, 2026-11-24) [확인 필요]
  soldHeroTail: '팔고',
  soldHeroVerb: '받았어요',
  soldHeroAsk: '얼마 받았어요?',
  soldHowQ: '얼마나 팔았어요?',
  soldAllShort: '전부',
  soldPartShort: '일부',
  soldReceivedQ: '받은 금액',
  soldNow: (n: string) => `지금 금액 ${n}`,
  soldRemainQ: '남은 평가금액',
  soldToQ: '어느 통장에 들어왔어요?',
  soldNoTo: '입력하지 않을게요',
  soldToLine: (name: string, from: string, to: string) => `${name} ${from} > ${to}`,
  soldDo: '입력하기',
  // F-04a 만기 정리 한 화면 [확인 필요]
  maturedHero: '정리할까요?',
  maturedDateQ: '새 만기일',
  maturedDo: '정리하기',

  // F-04a 만기 금액 정리
  maturedTitle: '만기 금액은 어디로 옮겼어요?',
  maturedPast: '만기일이 지났어요', // [확인 필요] 2026-11-11 F-04 상세 띠(정리 전)
  maturedSettle: '정리하기', // [확인 필요]
  maturedMoved: '다른 통장으로', // [확인 필요]
  maturedRejoin: '다시 가입했어요', // [확인 필요]
  maturedPick: '어느 통장으로 옮겼어요?', // [확인 필요]
  maturedNoAccount: '옮길 통장이 없어요', // [확인 필요] 2026-11-26 제목 한 줄 + 아래 글자 버튼
  maturedAddAccount: '통장 추가하기', // [확인 필요]
  // F-04b~d 팔았어요
  sold: '팔았어요',
  unsure: '잘 모르겠어요',
  marketEdit: '시세 바꾸기',
  soldAmount: '받은 금액은 얼마예요?',
  // 2026-11-03 먼저 묻기(전부 / 일부만), 금액은 화면마다 하나
  soldHow: '얼마나 팔았어요?', // [확인 필요]
  soldAll: '전부 팔았어요', // [확인 필요]
  soldPart: '일부만 팔았어요',
  soldPartSub: '남은 평가금액도 물어볼게요', // [확인 필요]
  soldRemain: '남은 평가금액은 얼마예요?',
  soldTo_q: '받은 금액은 어느 통장에 들어왔어요?',
  soldDone: '팔았어요', // [확인 필요] 결과 제목
  toList: '목록으로 가기', // [확인 필요] F-04d 주 버튼(2026-11-03)
  soldTo: (name: string, amount: string) => `${name} +${amount}`,
  soldGain: (v: string) => `판 수익 ${v}`,
  graph: '금액 그래프', // [확인 필요] 요소 이름
  editedBy: (date: string, name: string) => `${date} ${name}`,
  maturedDone: '정리했어요', // [확인 필요]
  maturedDateError: '오늘 뒤 날짜를 넣어 주세요', // [확인 필요]

  // F-04
  amountLabel: '금액', // [확인 필요]
  // 2026-12-22 ‘템플릿 상세와 통일’: 월급 줄 상세처럼 질문 제목 + 금액 칸.
  // 제목 문구는 추가 화면과 같은 말(amountAsset·amountDebt)을 쓰고, 시세만 따로
  marketQ: '지금 시세는 얼마예요?',
  amountEdit: '금액 고치기', // [확인 필요] 2026-11-04 F-04 1번 버튼(2026-11-11 주 버튼)
  cancel: '취소',
  rateInvalid: '0~30% 사이로 입력해 주세요', // [확인 필요] F-03g와 F-04 같은 규칙(2026-11-12 D5 = A)
  countInvalid: '숫자만 입력해 주세요', // [확인 필요]
  saveEdit: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  remove: '삭제',
  removed: '휴지통으로 옮겼어요',
  saved: '저장했어요', // [확인 필요]
  saveFailed: '저장하지 못했어요', // 13 공통 상태 10번 저장 실패(2026-11-12 S8-16)
  readOnly: (name: string) => `${name}님 항목이라 볼 수만 있어요`,
  history: '기록', // 23 F-04 5번(2026-12-22 사용자 결정 ‘추가·수정·빼기 로그’, 예전 ‘수정 내역’)
  changeBy: (sign: string, amount: string) => `${sign}${amount}`,
  historyEmpty: '아직 수정 내역이 없어요', // [확인 필요]
  createdLabel: '처음 입력한 날', // [확인 필요]
  menu: '항목 메뉴',
  principal: (amount: string) => `원금 ${amount}`,
  owner: '누구 몫', // 2026-12-22 ‘명의’에서 바꿈(템플릿 줄과 같은 말)
  maturityLabel: '만기일', // [확인 필요]
  paymentLabel: '월 납입액', // [확인 필요]
  repaymentLabel: '월 상환액', // [확인 필요]
  monthlyRepay: (v: string) => `매달 ${v}`, // [확인 필요] F-02 부채 줄 보조
  rateLabel: '금리', // [확인 필요]
  countLabel: '납입 회차', // [확인 필요]

  // F-08 자산 순위(23 F-08, 2026-11-04 카드 없이 문장 + 곡선 + 굵은 띠 + 이름·값 줄)
  rankTitle: '자산 순위', // [확인 필요]
  rankOpen: '자산 순위 보기', // F-08c 지난 요청 화면 주 버튼(2026-11-16 문구 리뷰)
  rankHero1: '우리 자산은 전체 가구 중', // [확인 필요]
  rankHero2: (pct: number, open = false) => (open ? `상위 ${pct}% 안이에요` : `상위 ${pct}%예요`), // [확인 필요] open = P90 이상
  rankAxis: { low: '하위', mid: '중간', high: '상위' },
  rankYou: '우리',
  rankAria: (pct: number) => `우리나라 전체 가구 중 상위 ${pct}%`,
  rankBasis: (label: string, ym: string) => `${label}, ${ym} 말 기준`,
  rankOurs: (month: number) => `${month}월 순자산`,
  rankMedian: '전체 가구 중앙값', // [확인 필요]
  rankBracket: (i: number) => `순자산 구간 ${i + 1}번째`,
  // 지난달 대비(히어로 아래 한 줄): ‘9월보다 [3%p] 올랐어요’
  rankPrev: (m: number) => `${m}월보다 `, // [확인 필요]
  rankUp: ' 올랐어요', // [확인 필요]
  rankDown: ' 내려갔어요', // [확인 필요]
  rankSame: (m: number) => `${m}월과 같아요`, // [확인 필요]
  rankPp: (p: number) => `${p}%p`,
  // 다음 칸까지
  rankNextLabel: (top: number) => `상위 ${top}%까지`, // [확인 필요]
  rankNextBig: (amount: string) => `${amount} 남았어요`, // [확인 필요]
  // 연령대 비교(계산·배분 7-7): 연령대별 중앙값만 공공 통계에 있어 순위 없이 중간보다 많은지만
  rankAge: { '20s': '20대', '30s': '30대', '40s': '40대', '50s': '50대', '60s': '60대 이상' },
  rankAgeTitle: (band: string) => `${band} 가구와 비교`, // [확인 필요]
  rankAgeMore: (band: string) => `${band} 가구 중간값보다 `, // [확인 필요] + 금액 + rankAgeMoreTail
  rankAgeMoreTail: ' 많아요',
  rankAgeBelow: (band: string) => `${band} 가구 가운데 중간보다 아래예요`, // [확인 필요] 계산·배분 7-3 말투(사실만)
  rankAgeMedian: (band: string) => `${band} 가구 중간값`,
  rankDebt: '부채 비율', // [확인 필요] 부채 ÷ 자산
  rankFinancial: '자산 중 금융자산', // [확인 필요] 예금·투자·보험·보증금
  rankAgeAvg: (band: string, pct: number) => `${band} 가구 평균 ${pct}%`,
  rankPct: (pct: number) => `${pct}%`,
  rankAgeNote: '가구주 나이별 공공 통계 기준', // [확인 필요]
  // 2026-11-10 QA 2구간: 출생연도를 온보딩에서 묻지 않고 F-08에서(23 F-08 7번)
  rankAskBirth: '출생연도 알려 주기', // [확인 필요]
  rankAskBirthSub: '또래와 비교해 드려요', // [확인 필요]
  // F-01 v2.2(2026-11-13): 평가금액 기준 + 전환
  // F-03q 빠르게 입력하기(2026-11-13)
  quickEntry: '큰 항목만 빠르게 입력하기', // [확인 필요] F-03a 맨 위(줄 끝 ›)
  quickTitle: '큰 항목만 빠르게 입력해 볼까요?', // [확인 필요]
  // 2026-11-29 칸 이름은 칩 표(23 ‘자산·부채 칩 표’) 묶음 이름과 같게(예전 ‘현금·예적금’ ‘집·보증금’ ‘연금·보험’)
  quickFields: {
    cash: '현금성',
    invest: '투자',
    home: '부동산',
    pension: '연금',
    loan: '대출',
  }, // [확인 필요]
  // 적금을 어디에 넣는지, 저금과 두 번 세지 않음(2026-11-13 실구동, 06 6장) [확인 필요]
  quickCashHelp: '적금 통장도 여기에 입력해요',
  quickNoDouble:
    '모은 금액은 자산에 입력한 통장이나 투자에 이미 들어 있어서 순자산에 따로 더하지 않아요',
  quickHide: (name: string) => `${name} 파트너에게 숨기기`,
  quickSave: '저장하기',
  quickSaved: (n: number) => `${n}개를 입력했어요`, // [확인 필요]
  // F-03e 연결할 때(23 ‘F-03e 연결할 때’, 2026-11-16 5차 검토 B5)
  shareConnectHelp: '혼자 쓸 때 입력한 자산은 고르기 전까지 숨겨 뒀어요', // [확인 필요]
  shareConnectSave: '저장하기',
  shareConnectDone: '자산 공개를 정했어요', // [확인 필요]
  quickPlaceholder: '0원',
  // F-08 v2.2 (가) 순위(두 사람 모두 동의, 둘의 합)
  rankPairHero1: (band: string | null) => (band ? `${band} 가구 가운데` : '전체 가구 가운데'), // [확인 필요]
  rankPairOurs: (month: number) => `${month}월 둘의 순자산`, // [확인 필요]
  rankHomeBadge: '홈에 순위 표시', // [확인 필요] 기본 끔. 2026-12-29 시안(예전 ‘홈에 보여 주기’)
  rankRefreshAd: '새로 확인하기', // [확인 필요] 앞에 ‘광고’ 표시
  rankStaleNote: (month: number) => `${month}월에 본 결과예요`, // [확인 필요]
  rankNotYet: '아직 확인하지 않았어요', // [확인 필요] 다시 동의한 뒤 저장 순위가 없을 때
  rankAd: '광고',
  rankCheck: '확인하기', // [확인 필요] F-01 순위 줄과 같은 말(다시 동의한 뒤 광고 앞)
  rankEmptyLine: '아직 입력한 자산이 없어요', // [확인 필요] 2026-11-26 제목 한 줄(‘왜’는 아래 버튼 글자에)
  rankMore: '자세히', // [확인 필요] 설명 시트 열기
  rankMoreTitle: '순위는 이렇게 봐요', // [확인 필요]
  // 2026-12-29 사용자 승인 시안 ‘자산 순위 다듬기’: 시트는 무엇을 무엇과 비교했는지 → 중간값의 뜻과 값 → 다음 구간 기준 → 출처.
  // 그래프 아래 출처 한 줄은 통계 이름만(RANK_BASIS.label) + ‘자세히’
  rankMoreCompare: (band: string | null) =>
    band
      ? `둘의 자산에서 부채를 뺀 순자산을 ${band} 가구와 비교했어요`
      : '둘의 자산에서 부채를 뺀 순자산을 전체 가구와 비교했어요. 같은 연령대만 비교한 결과는 아니에요', // [확인 필요]
  rankMoreMedian: (amount: string) =>
    `전체 가구를 순자산 순으로 세웠을 때 가운데 가구의 순자산은 ${amount}이에요`, // [확인 필요]
  rankMoreNext: (top: number, target: string) => `상위 ${top}%의 기준은 ${target}이에요`, // [확인 필요]
  rankMoreClose: '닫기',
  rankEmptyCta: '자산 입력하고 순위 보기', // [확인 필요] F-08 자산이 없을 때 주 버튼(F-01 순위 줄과 같은 말)
  // F-08 v2.2 (나) 순위 없음
  rankPeerLine: (amount: string) => `또래 가구 중간값은 ${amount}이에요`, // [확인 필요]
  /** (나) 보조 “2025년 가계금융복지조사(2025년 3월 말), 30대 가구 기준”(23 F-08 v2.2) */
  rankPeerSub: (label: string, ym: string, band: string) => `${label}(${ym} 말), ${band} 가구 기준`,
  rankAskPair: (name: string) => `${name}님과 같이 순위 보기`, // [확인 필요]
  rankAskWaiting: (name: string) => `${name}님 답을 기다리고 있어요`, // [확인 필요]
  rankAskAnswer: (name: string) => `${name}님이 같이 보자고 해요`, // [확인 필요]
  // F-08c 순위 같이 보기 동의
  consentSendTitle: '둘의 자산을 합쳐 전체 가구와 비교해요', // [확인 필요] 06 7-8 연령대 분포가 들어오면 ‘또래 가구와’
  consentSendHelp: (name: string) => `${name}님도 좋다고 하면 보여요`, // [확인 필요]
  consentSend: '같이 보자고 하기', // [확인 필요]
  consentSent: (name: string) => `${name}님에게 물어봤어요`, // [확인 필요]
  // 2026-12-10 사용자 결정 ‘긴 제목 줄이기’: 제목은 짧은 질문, 누가 청했는지는 보조 줄
  consentAskTitle: '자산 순위를 같이 볼까요?',
  consentAskHelp: (name: string) => `${name}님이 같이 보자고 했어요. 숨긴 자산은 빼고 합쳐요`, // [확인 필요]
  consentYes: '좋아요', // [확인 필요]
  consentNo: '괜찮아요', // [확인 필요]
  consentAccepted: '이제 자산 순위를 같이 봐요', // [확인 필요] 서버 알림 문구와 같음
  consentGone: '이미 답했거나 기한이 지난 요청이에요', // [확인 필요]
  consentFailed: '잠시 문제가 생겼어요. 다시 시도해 주세요',
};
