import { sharedCopy } from '../../shared/copy';

// 파트너 합류 문구(docs/spec/18-partner-join.md, 15 A-07). 기획서 “ ” 안 문장을 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
/** 호칭이 있으면 “찬우님이”, 없으면 “파트너가”(2026-11-11 S3-29) */
const who = (name: string) => (name ? `${name}님이` : '파트너가');

export const copy = {
  // P-10 합류 축하. 2026-12-11 사용자 결정 ‘UX 라이팅도 바꾸자’(한국 앱 완료 화면처럼 **무엇이 끝났는지**
  // 를 제목이 못 박고, 무엇이 달라지는지는 보조 줄에): 예전 “~님과 미래를 도모해나가요!”는 결과를 말하지 않았다
  joinedTitle: (starter: string) =>
    starter ? `${starter}님과 연결됐어요!` : '파트너와 연결됐어요!',
  // 2026-12-11 사용자 결정 “이제 월급과 저축·투자를 같이 봐요는 별론데” → 보조 줄을 없앰:
  // 축하 자리는 제목 한 줄(“{이름}님과 연결됐어요!”)만 둔다(‘설명은 기본으로 쓰지 않는다’와 같은 결).
  // 대기 변형 문구(‘월급 계획을 만들면 알려 드릴게요’)는 2026-12-11 대기 개념과 함께 없앴다
  toHomeAfter: '홈으로 가기',
  // P-09 합류 때 모은 금액(18 ‘P-09 v3’, 2026-11-30: 상대가 만든 첫 공동 저금에 더함) [확인 필요]
  savedTitle: '지금까지 모은 금액을 알려 주세요',
  savedHelp: (starter: string, name: string) =>
    `${starter ? `${starter}님과` : '파트너와'} 같이 모으는 ‘${name}’에 더해서 둘이 모은 금액을 바로 보여 드려요`,
  savedLabel: '지금까지 모은 금액',
  savedNote: '이 금액은 처음 한 번만 넣어요',
  savedStart: '더하기',
  // 합류가 끝난 초대(취소, 잡아 둔 24시간 지남, 2026-11-11 D1) [확인 필요]
  endedTitle: '초대가 취소됐거나 기한이 지났어요',
  // 2026-12-07 ADR 0013: 앱은 둘이어야 시작하므로 ‘혼자 시작하기’라는 길은 없다.
  // 끝난 초대로 못 들어온 사람은 **자기가 시작한 사람이 되어** 상대를 초대한다(온보딩 뒤 O-70 대기)
  endedHelp: '받은 코드를 다시 넣거나, 내가 시작해서 초대할 수 있어요', // [확인 필요] 18 ‘합류 잡아 두기’
  startSolo: '내가 시작하기', // [확인 필요] 2026-12-07 ADR 0013(예전 ‘혼자 시작하기’)
  // P-11 알림 종류 골라 켜기(2026-11-13 v2.2, 18 P-11 표) [확인 필요]
  // 2026-12-11 사용자 결정 ‘P-11은 O-55와 같은 모양으로’: 종류 고르기를 없애고 허용만 묻는다
  pushTitle: '알림을 받을까요?',
  pushHelp: '파트너가 확인하거나 바꾸면 바로 알려 드려요',
  /** 설정 S-14 목록 제목(P-11에서 쓰던 제목, 2026-12-11부터 설정에서만) */
  kindsTitle: '이런 알림을 보내 드려요',
  // 알림 종류 이름·보조 줄은 S-14와 같은 한 벌(2026-11-29, shared/copy.ts notifKinds)
  kinds: sharedCopy.notifKinds,
  kindsHelp: sharedCopy.notifKindsHelp,
  pushAllow: '알림 받기',
  // 대기 화면 ‘알려 주기’(18 v2.2)는 2026-12-11 사용자 결정으로 기다리는 안내와 함께 없앰
  later: '나중에 할게요',
  next: '다음',
  retry: '다시 시도',
  saveFailed: '저장하지 못했어요', // 2026-11-29 저장 실패 Toast는 13 공통 상태 10번 하나(예전 서버 오류 문구)
  failed: '잠시 문제가 생겼어요. 다시 시도해 주세요', // 저장이 아닌 실패(‘알려 주기’), 13 공통 상태 7번
  estimated: '추정',

  // P-01 / A-07 초대 카드(2026-12-09 사용자 결정 ‘초대 흐름’ 1·6번): 파트너가 보낸 편지 한 문장이
  // 제목이고(모든 초대가 같은 **고정 문구** — 보내는 사람이 고치지 않는다), 누가 보냈는지는 보조 줄로.
  // 편지 문장과 그 대답(주 버튼)만 반말이다(파트너의 말이고 그 말에 답하는 자리라서, 15 A-07 1번 예외)
  // 2026-12-11 사용자 결정 ‘제목 두 줄로’: 한 줄이면 좁은 창에서 꽉 차 보여 뜻 단위로 끊어 둔다
  // (A-06 PIN 제목과 같은 방식, AuthLayout 제목은 `white-space: pre-line`). 문구 자체는 그대로
  invitedLetter: '우리 이제 미래를 좀\n도모해 볼까 해…',
  /** 제목 아래 조용한 한 줄(2026-12-11 사용자 결정 ‘편지 컨셉 버리고 O-70과 같은 구도’로 ‘From. {이름}’에서 되돌림) */
  invitedFrom: (inviter: string) => `${inviter ? `${inviter}님이` : '파트너가'} 보낸 초대예요`,
  joinYes: '좋아, 함께 해보자',
  codeLabel: '초대 코드',
  // P-01 코드 직접 입력(O-01 ‘코드 입력하기’)
  codeTitle: '받은 초대 코드를 넣어 주세요',
  codeHelp: '파트너가 보낸 6자리 코드예요', // [확인 필요]
  joinAs: (provider: string) => `${provider} 계정으로 합류해요`,
  otherAccount: '다른 계정',
  join: '합류하기',
  toHome: '홈으로 가기', // 2026-11-10 ‘이번 달로’ 대신(15 A-07 7번 ‘홈으로’, 주 버튼 말투)
  reenterCode: '코드 다시 입력하기', // [확인 필요] 로그인 전 합류 불가(2026-11-10)
  toStart: '처음으로', // [확인 필요] 로그인 전 합류 불가 보조 버튼
  // 초대 정보를 못 불러옴(13 공통 상태 6·7번)
  offlineTitle: '연결이 끊겼어요',
  offlineHelp: '다시 연결되면 이어서 볼 수 있어요',
  errorTitle: '잠시 문제가 생겼어요',
  cancel: '취소',
  errors: {
    expired: '초대가 만료됐어요. 새 코드를 요청해 주세요',
    invalid: '코드를 다시 확인해 주세요',
    locked: '10분 뒤에 다시 입력해 주세요',
    already_connected: '이미 우리 둘 공간이 연결돼 있어요', // [확인 필요]
    own_code: '내가 만든 초대 코드예요',
    used: '이미 합류가 끝난 초대예요',
    unavailable: '사용할 수 없는 초대예요',
  },
  // 코드 오류 이유(2026-11-15 3차 검토: ‘1’을 넣으면 이유 없이 거절됐음) [확인 필요]
  codeConfusable: '초대 코드에는 0, 1, I, O가 없어요. 받은 코드를 다시 확인해 주세요',
  codeRule: '초대 코드는 영문 대문자와 숫자 6자예요',
  hasRecords: '이미 시작한 기록이 있어요',
  hasRecordsHelp: '월 수입과 내 명의 자산·부채만 옮겨요',
  // P-02a 혼자 쓰던 기록 옮기기
  moveTitle: '내 정보만 옮겨요',
  paydayDay: (d: number) => `${d}일`,
  moveVisLabel: (name: string) => `${name} 공개 범위`,
  moveVis: { all: '모두 보여 주기', sum: '총액만 보여 주기', private: '숨기기' } as Record<
    string,
    string
  >, // 2026-11-09 3단계
  moveNone: '옮길 정보가 없어요',
  moveDo: '옮겨요', // [확인 필요] 옮길 항목 묶음 이름(2026-11-03)
  moveSalaryLabel: '월 수입',
  moveDay: (day: string) => `월 수입날 ${day}`,
  moveSkipItems: { goals: '저축·투자', splits: '월 수입 계획', lists: '월 수입날 확인 목록' }, // 2026-11-08 [확인 필요]
  moveCount: (n: number) => `${n}개`,
  moveSkip: '안 옮겨요',
  moveKeep: '30일 동안 보관한 뒤 지워요',
  moveCopy: '사본 내려받기',

  // P-02b
  // 2026-12-10 사용자 결정 ‘긴 제목 줄이기’: 제목에서 이름을 빼 한 줄로(누가 넣었는지는 아래 보조 줄)
  prefillTitle: '미리 입력해 둔 내 정보가 있어요',
  prefillHelp: (starter: string) => `${who(starter)} 합류 전에 넣어 둔 내 명의예요`,
  prefillIncome: '월 수입', // [확인 필요] 항목명(정해 둔 한 달 금액이라 ‘입금’이 아니다)
  prefillOk: '확인하고 이어 쓸게요',
  prefillClear: '지우고 새로 입력할게요',

  // P-03 내 이름
  nameTitle: '내 이름이나 애칭을 알려 주세요',
  nameHelp: '파트너에게도 이 이름으로 보여요', // [확인 필요]
  /**
   * 2026-12-11 사용자 제보 “파트너 애칭도 이 화면에서 알려 주면 좋을 듯”: 초대한 사람 이름을 알고 있으니
   * 보조 줄에서 함께 알려 준다(‘파트너’ 대신 그 이름을 부르면 누구 공간에 들어가는지도 분명하다)
   */
  nameHelpWith: (starter: string) => `${starter}님에게도 이 이름으로 보여요`,
  /** 둘이 같은 이름이면 누가 누구인지 구분할 수 없다(‘누구 몫’, 알림, 활동 기록) */
  nameTaken: (starter: string) => `${starter}님과 같은 이름이에요. 다른 이름으로 알려 주세요`,
  namePlaceholder: '이름이나 애칭',
  nameRequired: '이름을 넣어 주세요',

  // P-05 내 월급(O-31과 같음)
  salary: '한 달 실수령액은 얼마예요?',
  salaryVariable: '매달 금액이 달라요',
  salaryVariableHelp: '보통 들어오는 금액을 입력해 주세요. 더 들어온 달은 그때 입력하면 돼요', // O-31과 같음(2026-11-13)
  payday: '월 수입날',
  paydayTitle: '월 수입날은 며칠이에요?',
  paydayLast: '말일',
  paydayCustom: '다른 날 직접 입력하기',
  paydayRange: '1~31 사이로 입력해 주세요',
  paydayShortMonth: '그날이 없는 달은 말일로 계산해요', // O-32와 같음
  paydayNone: '날짜가 정해져 있지 않아요', // [확인 필요] O-32와 같음(2026-11-13)
  checkValue: '입력한 값이 맞나요?',

  // P-06 월급 계획
  splitTitle: '내 월 수입을 이렇게 나눠 볼까요?', // [확인 필요]
  splitJointTitle: '같이 쓰는 월 수입 계획이에요', // [확인 필요]
  splitJointHelp: '내 월 수입을 더해 금액을 다시 채웠어요',
  splitDone: '이대로 저장하기',
  partnerPuts: (starter: string, amount: string) => `${starter}님이 매달 ${amount} 넣어요`, // [확인 필요]
  incomes: (a: string, b: string) => `${a}, ${b}`, // 합쳐서 수입 줄 아래 “{시작한 사람}님 350만 원, {나}님 270만 원”
  personIncome: (name: string, amount: string) => `${name ? `${name}님` : '파트너'} ${amount}`,
  changed: (before: string, after: string) => `${before} → ${after}`,
  splitChanged: (starter: string) => `${who(starter)} 방금 월 수입 계획을 바꿨어요`,
};
