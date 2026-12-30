import { sharedCopy } from '../../shared/copy';
// 설정 문구(docs/spec/25-settings.md S-10, S-11, S-11a, S-14, S-14a). 기획서 “ ” 안 문장을 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
export const copy = {
  title: '설정',
  back: '뒤로',
  myInfo: '내 정보', // 설정 홈 첫 줄 이름(예전 두 사람 이름 “찬우와 예빈”, 목적지와 어긋남, 2026-11-16)
  providers: { kakao: '카카오', google: '구글', apple: 'Apple' } as Record<string, string>,
  loggedIn: (p: string) => `${p}로 로그인했어요`,
  loginRow: '로그인', // 2026-12-03 사용자 결정 ‘설정 기준’: 이름 자리에 이메일을 넣지 않고 이름은 ‘로그인’
  state: {
    connected: '연결됨', // [확인 필요] 2026-11-16 (예전 “{이름}님과 연결돼 있어요”, 이름은 위 두 사람 카드에 있음)
    not_joined: '초대 중',
    unlink_pending: '연결 해제 대기 중',
    solo: '혼자 쓰는 중',
  },
  rows: {
    couple: '우리 둘', // [확인 필요] 2026-11-16 서랍 ‘우리 둘’을 설정 홈으로
    // ‘자산 순위 같이 보기’ 줄은 2026-12-30 ‘순위 개인 동의’로 없앰
    noti: '알림',
    security: '보안',
    lockOn: '앱 잠금 켜짐',
    lockOff: '앱 잠금 꺼짐', // [확인 필요]
    asking: (n: number) => `확인 요청 ${n}`,
    answers: '내 답 다시 보기',
    guide: '가이드 모아보기',
    screen: '화면',
    screenValue: '기기 설정을 따라요',
    mask: '금액 가리기',
    maskHelp: '이 기기에서만 모든 금액을 •••로 가려요',
    help: '도움말',
    data: '데이터',
    dataSub: '내보내기, 휴지통, 계정 삭제',
    about: '앱 정보·문의',
    widgets: '위젯', // 모바일 앱에서만(위젯 브리지가 있을 때)
  },
  later: '준비 중이에요', // [확인 필요] 아직 없는 화면 줄

  // S-11 내 정보와 월급
  me: '내 정보',
  nickname: '이름',
  notifyEmail: '알림 이메일',
  // S-11b 알림 이메일 수정(2026-12-30 승인 시안: S-11c와 같은 한 화면 입력, 예전 질문 “알림 받을 이메일을 알려 주세요”는 가입 A-04에만)
  notifyEmailTitle: '알림 이메일 수정',
  notifyEmailLabel: '알림 받을 이메일',
  notifyEmailHelp: '로그인 이메일은 바뀌지 않아요',
  emailError: '이메일 주소를 다시 확인해 주세요',
  save: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  saved: '저장했어요', // [확인 필요]
  marriage: '두 사람 사이',
  marriageValue: {
    married: '결혼했어요',
    engaged: '결혼 준비 중이에요',
    // O-11 3지선다(2026-11-30, 옛 ‘같이 살아요’는 연애 중이에요로 봄). 예전 값 undecided는 보이지 않음(2026-11-16 문구 리뷰)
    dating: '연애 중이에요',
  },
  weddingDay: { married: '결혼한 날', engaged: '결혼식' }, // [확인 필요] 2026-11-30 ‘결혼 예정일’ → ‘결혼식’(O-12와 같은 말)
  datingStart: '연애를 시작한 날', // 2026-11-30 모든 사이에서 줄 보임
  weddingPlannedMonth: (y: number, m: number) => `${y}년 ${m}월 예정`, // [확인 필요]
  undecidedValue: '미정', // [확인 필요] 결혼 준비 중이고 예정이 없을 때
  weddingDateNone: '날짜 정하기', // [확인 필요] 2026-11-24 결혼했어요인데 날짜가 비어 있을 때 줄 값(글자 버튼 모양 아님, 줄 누르면 S-11h)
  birthYearRow: '출생연도',
  birthYearValue: (y: number) => `${y}년생`, // [확인 필요]
  salaryGroup: '월 수입',
  mySalary: '내 월 수입',
  // 2026-12-03 사용자 결정 ‘설정 기준’: 값 자리에는 금액만 두고 월급날은 이름 아래 보조 줄로
  salaryDayEvery: (day: string) => `매달 ${day}`,
  variable: '매달 달라요',
  // 파트너 월급 줄(내 월급 줄 아래 보기만, 2026-11-15 3차 검토: 내 것 먼저) [확인 필요]
  partnerSalaryRow: (name: string) => `${name}님 월 수입`,
  salaryModeValue: { separate: '월 수입은 각자 써요', joint: '월 수입을 합쳐서 써요' }, // [확인 필요]
  planDay: '월 수입날 확인 목록 만드는 날',
  lastDay: '말일',
  paydayCustom: '다른 날 직접 입력하기', // 2026-11-25 A안(O-32와 같음)
  paydayRange: '1~31 사이로 입력해 주세요',
  paydayShortMonth: '그날이 없는 달은 말일로 계산해요',
  dayN: (n: number) => `${n}일`,
  laterPayday: '늦은 월 수입날',
  // 2026-12-08 사용자 제보 “글씨 너무 큰 듯?”: 문장이 이름 자리(17/400)에 들어가 있었다.
  // 설정 기준(2026-12-03 ‘설정을 기준으로’)대로 이름 자리는 짧은 이름, 설명 문장은 보조 줄 13 `stone`로 내림
  holidayShift: '주말·공휴일 앞당기기', // 기획서 25 9번 요소 이름 그대로
  holidayShiftHelp: '월 수입날이 쉬는 날이면 앞당겨 보여 줘요',
  holidayShiftLabel: '주말·공휴일 앞당기기', // [확인 필요] 줄 이름
  logout: '로그아웃',
  loggedOut: '로그아웃했어요',
  failed: '잠시 문제가 생겼어요. 다시 시도해 주세요',
  saveFailed: '저장하지 못했어요', // 2026-11-29 저장 주 버튼 실패 Toast는 13 공통 상태 10번 하나
  unlinkPendingLocked: '연결 해제 대기 중에는 바꿀 수 없어요', // [확인 필요]

  // S-11a 이름 수정(2026-12-30 승인 시안: S-11c와 같은 한 화면 입력, 예전 질문 “내 이름이나 애칭을 알려 주세요”는 온보딩 O-03에만)
  nicknameTitle: '이름 수정',
  nicknameLabel: '이름 또는 애칭',
  /** 2026-12-11: 둘이 같은 이름이면 누가 누구인지 구분할 수 없다(P-03과 같은 규칙, core sameNickname) */
  nicknameTaken: (partner: string) => `${partner}님과 같은 이름이에요. 다른 이름으로 알려 주세요`,

  // S-11c 내 월급(O-31과 같음)
  salaryQ: '한 달 실수령액은 얼마예요?',
  payday: '월 수입날',
  salarySaved: '월 수입을 바꿨어요', // [확인 필요]

  // S-11d 월급날 확인 목록 만드는 날
  planDayQ: '월 수입날 확인 목록을 언제 만들까요?', // [확인 필요]
  paydayOf: (name: string, d: string) => `${name} 월 수입날 ${d}`,
  planDaySaved: '월 수입날 확인 목록 만드는 날을 바꿨어요', // [확인 필요]

  nextPayday: '다음 월 수입날',

  // S-11g·h·i
  marriageQ: '두 사람은 어떤 사이예요?',
  // 2026-11-30 O-12와 같은 날짜 질문(core relationDateAsk)
  relationDateQ: {
    wedding_done: '결혼한 날은 언제예요?',
    wedding_planned: '결혼식은 언제예요?',
    dating_start: '연애를 시작한 날은 언제예요?',
  },
  // 2026-12-30 사용자 승인 시안 ‘두 사람 사이 FormScreen’: 머리 제목 = 화면 이름(줄 이름 ‘두 사람 사이’), 질문은 섹션 제목
  marriageNowQ: '현재 두 사람은 어떤 사이예요?',
  // 연애 중으로 바꿀 때, 저장된 결혼 날짜가 있을 때만(지워지는 정보 안내)
  marriageClearNote: {
    married: '저장하면 결혼한 날이 지워져요. 연애를 시작한 날은 그대로예요.',
    engaged: '저장하면 결혼식 날짜가 지워져요. 연애를 시작한 날은 그대로예요.',
  },
  // 결혼했어요·결혼 준비 중으로 바꿀 때, 저장된 결혼 날짜가 있을 때만(다음 화면에서 바뀜)
  marriageReplaceNote: {
    married: '다음 화면에서 결혼한 날을 저장하면 기존 결혼 날짜가 바뀌어요.',
    engaged: '다음 화면에서 결혼 예정일을 저장하면 기존 결혼 날짜가 바뀌어요.',
  },
  // S-11h 머리 제목과 섹션 제목(같은 시안). 시트 제목·화면 읽기 이름은 위 relationDateQ 질문 그대로
  relationDateTitle: {
    wedding_done: '결혼한 날 수정',
    wedding_planned: '결혼 예정일',
    dating_start: '연애 시작일 수정',
  },
  relationDateSection: {
    wedding_done: '결혼한 날',
    wedding_planned: '결혼식 날짜',
    dating_start: '연애를 시작한 날',
  },
  weddingUndecided: '아직 안 정했어요',
  relationDateLater: '나중에 입력할게요',
  pastOnly: '오늘까지의 날짜를 넣어 주세요', // [확인 필요] O-12와 같음
  futureOnly: '내일부터의 날짜를 넣어 주세요', // [확인 필요] O-12와 같음
  // S-11i 출생연도(2026-12-30 승인 시안: S-11c와 같은 한 화면 입력, 예전 질문 “{나}님은 몇 년생이에요?”는 없앰)
  birthYearTitleNew: '출생연도 입력',
  birthYearTitleEdit: '출생연도 수정',
  birthYearPick: '연도 선택', // 비어 있는 한 줄 자리표시 + 시트에서 아직 안 골랐을 때 주 버튼(꺼짐)
  birthYearHelp: '또래 가구와 자산을 비교할 때 사용해요.',

  // S-12 우리 둘 정보
  coupleTitle: '우리 둘 정보', // [확인 필요]
  connected: '연결됨',
  weddingPlanned: '결혼 예정일',
  weddingDone: '결혼일',
  dday: (n: number) => (n === 0 ? '오늘' : n < 0 ? `D+${-n}` : `D-${n}`), // 지난 날 D+[확인 필요]
  // 2026-11-11 S3-18 기획 문장 그대로(호칭과 상관없이)
  inviteFirstAny: '함께할 사람을 초대해 주세요',
  // 2026-11-11 D6: 누르면 코드를 바로 만들고 O-07과 같은 상자 + 링크 복사 + 카톡으로 보내기
  inviteMake: '초대하기', // [확인 필요] ‘초대 코드 만들기’ 대신
  inviteUntil: (md: string) => `${md}까지`,
  inviteExpired: '초대가 만료됐어요',
  newCode: '새 코드 받기',
  newCodeDone: '새 코드를 받았어요. 이전 코드는 이제 못 써요', // [확인 필요]
  // 2026-11-11 D4: 받은 코드로 합류(→ P-01 코드 입력)
  haveCode: '받은 초대 코드가 있어요', // [확인 필요]
  activityLog: '활동 기록', // [확인 필요] 2026-11-15 S-12 → 알림 화면(파트너가 바꾼 것)
  // 2026-11-11 D1 합류하는 중(누가 ‘합류하기’를 눌러 코드를 24시간 잡아 둠) [확인 필요]
  joiningTitle: '파트너가 합류하는 중이에요',
  joiningHelp: '합류를 마치면 알려 드릴게요. 24시간이 지나면 다시 초대할 수 있어요',
  inviteCancel: '초대 취소',
  inviteCancelQ: '초대를 취소할까요?',
  inviteCancelBody: '합류하던 사람은 처음부터 다시 해야 해요. 지금 코드는 더 쓸 수 없어요',
  inviteCancelOk: '취소할게요',
  inviteCancelKeep: '그대로 둘게요',
  inviteCancelled: '초대를 취소했어요',
  /** S-10·S-12 미합류 상태(S3-18: 만료돼도 ‘초대 중’이던 것) */
  inviteState: (k: 'before' | 'inviting' | 'joining' | 'expired') =>
    ({ before: '초대 전', inviting: '초대 중', joining: '합류하는 중', expired: '초대 만료' })[k], // [확인 필요] 초대 전, 합류하는 중, 초대 만료

  unlink: '연결 해제',
  pendingWait: (name: string) => `${name}님 답을 기다리고 있어요`,
  pendingReceived: (name: string) => `${name}님이 연결 해제를 요청했어요`,
  seeRequest: '확인하기', // [확인 필요]
  frozen: '해제 전까지 월 수입 계획을 고칠 수 없어요', // [확인 필요]
  cancelRequest: '요청 취소',
  cancelled: '연결 해제 요청을 취소했어요', // [확인 필요]
  pendingWhen: (name: string, md: string) => `${name}님이 확인하거나 ${md}이 되면 해제돼요`, // [확인 필요]

  // S-12a·c·d 연결 해제(같이 쓰던 데이터는 나누지 않고 모두 지움)
  unlinkQ: '연결을 해제할까요?', // [확인 필요]
  // 2026-11-13 v2.2(08 7장): 내 것은 남기고 같이 쓰던 것만 지움 [확인 필요]
  unlinkKeepTitle: '남는 것',
  unlinkKeep: '내 명의 자산과 대출, 내 몫 월 수입 계획과 저축·투자, 모은 내역', // [확인 필요] 2026-11-30 v3(25 S-12a)
  unlinkGoneTitle: '지워지는 것',
  unlinkGone: '같이 쓰던 월 수입 계획과 저축·투자, 공동 명의, 경조사',
  unlinkWhen: (name: string) => `${name}님이 확인하거나 14일이 지나면 해제돼요`, // [확인 필요]
  exportFirst: '데이터 내보내기', // 2026-12-15 사용자 결정(예전 ‘먼저 내보내기’)
  next: '다음',
  // 2026-12-10 사용자 결정 ‘긴 제목 줄이기’: S-12d 제목은 짧은 질문, 누가 요청했는지는 보조 줄
  // (홈 띠·설정 줄에서 쓰는 ‘{이름}님이 연결 해제를 요청했어요’ 문구는 그대로)
  requestedBy: '연결을 끊을까요?',
  requestedByHelp: (name: string, md: string) => `${name}님이 요청했어요. ${md}에 해제돼요`,
  unlinkOn: (md: string) => `${md}에 해제돼요`, // [확인 필요]
  unlinkYes: '해제할게요', // [확인 필요] 2026-11-13 S-12d 보조(주 버튼은 ‘데이터 내보내기’)
  unlinkNowQ: '지금 연결을 해제할까요?', // [확인 필요] D3 확인 Modal
  unlinkNowBody: (md: string) =>
    `${md}을 기다리지 않고 바로 해제돼요. 같이 쓰던 것만 지워지고 각자 것은 남아요`, // [확인 필요] 2026-11-13
  unlinkNowOk: '해제할게요', // [확인 필요]
  unlinkNowKeep: '다시 생각할게요', // [확인 필요]
  /** 13 공통 상태 9번(오프라인에서 막힌 동작, 버튼 위 한 줄) */
  needOnline: '인터넷에 연결되면 할 수 있어요',
  unlinkedTitle: '연결이 해제됐어요', // [확인 필요]
  unlinkedHelp: '내 월급 계획과 저축·투자, 자산은 그대로예요', // 2026-12-14 사용자 결정: 한 줄로 줄임(08 7장, 25 S-12 계열 문구)
  startSolo: '시작하기', // [확인 필요]
  ok: '확인', // [확인 필요]
  newInvite: '새로 초대하기',
  reconnect: '다시 연결하기',
  reconnectSent: (name: string) => `${name}님에게 다시 연결하자고 했어요`, // [확인 필요]
  reconnectAsked: (name: string) => `${name}님이 다시 연결하자고 해요`,
  // 2026-11-13 v2.2 S-12g: 복구 없는 새 연결(D10), 7일에 1번 [확인 필요]
  reconnectFresh: '연결하면 새로 같이 시작해요',
  reconnectYes: '연결할게요',
  reconnectNo: '괜찮아요',
  reconnectBlock: '다시 받지 않을게요',
  reconnectGone: '지금은 받은 요청이 없어요',
  reconnectTooSoon: '다시 연결 요청은 7일에 한 번 보낼 수 있어요',
  reconnectClosed: '지금은 다시 연결할 수 없어요',
  confirmQ: '확인을 위해 ‘연결 해제’라고 입력해 주세요', // [확인 필요]
  confirmWord: '연결 해제',
  send: '연결 해제 요청하기', // [확인 필요]
  sent: (name: string) => `${name}님에게 연결 해제를 요청했어요`, // [확인 필요]

  // 자산 공개 이름(내 정보 내보내기)
  vis: { all: '모두 보여 주기', sum: '총액만 보여 주기', private: '숨기기' } as Record<
    string,
    string
  >,
  visDefault: '새 항목 기본값',
  visDefaultSub: '내 자산·내 부채', // [확인 필요]
  visApplyAll: (n: number) => `이미 있는 항목 ${n}개도 바꿀까요?`,
  visAll: '모두 바꾸기',
  visNewOnly: '새 항목만',
  visFixed: [
    // 기획서 25 S-13 2번 “월급을 합쳐서 쓰면 월급 계획은 늘 같이 봐요” 등
    '월 수입을 합쳐서 쓰면 월 수입 계획은 늘 같이 봐요',
    '우리 둘 저축·투자와 공동 명의 항목은 늘 같이 봐요', // [확인 필요] 2026-11-08 ADR 0007
    '경조사는 늘 같이 봐요',
  ],
  visFixedTitle: '항상 함께 보는 것', // [확인 필요]
  visMine: '내 항목', // [확인 필요]
  visNone: '내 명의 항목이 없어요',
  visGoals: '내 저축·투자', // [확인 필요]
  goalVis: { all: '모두 보여 주기', amount: '총액만 보여 주기' } as Record<string, string>,
  visDebt: '부채', // [확인 필요] 항목 이름표
  visLabel: (name: string) => `${name} 공개 범위`,

  // S-21 휴지통
  trash: '휴지통',
  trashNote: '지운 항목은 30일 뒤 완전히 지워져요',
  trashKinds: {
    asset: '자산',
    debt: '부채',
    goal: '저축·투자',
    care_day: '경조사',
  } as Record<string, string>,
  trashWhen: (md: string) => `${md}에 지웠어요`,
  trashLeft: (n: number) => `${n}일 남음`,
  restore: '되살리기',
  restored: '되살렸어요',
  restoredUnlinked: '원래 함께 있던 항목이 없어 이것만 되살렸어요', // 25 S-21 3번, 09 ‘삭제 연결 처리’
  /** S-02 할 일 ‘되돌리기’ 버튼(토스트 ‘되돌리기’는 2026-12-04 전부 없앰) */
  undo: '되돌리기',
  marketing: '마케팅 정보 받기',
  marketingAt: (date: string) => `${date} 동의`,
  more: '더보기', // [확인 필요] ⋯ 버튼 이름
  purge: '영구 삭제',
  purgeQ: '완전히 지울까요?',
  purgeBody: '되돌릴 수 없어요',
  purgeYes: '지울게요',
  emptyTrash: '휴지통 비우기',
  emptyQ: (n: number) => `${n}개를 완전히 지울까요?`,
  trashEmpty: '휴지통이 비어 있어요',
  purged: '완전히 지웠어요', // [확인 필요]

  // S-18 데이터
  data: '데이터',
  exportTitle: '내보내기',
  exportScreen: '데이터 내보내기', // S-18 줄 이름 = S-18a 머리 제목(2026-12-30)
  scope: { mine: '내 데이터', joint: '공동 데이터' } as Record<string, string>,
  scopeLabel: '범위', // [확인 필요]
  formatCsv: '엑셀(CSV)',
  formatPdf: 'PDF 요약',
  formatLabel: '형식', // [확인 필요]
  doExport: '내보내기',
  exporting: '파일을 만들고 있어요',
  exportingBar: '파일 만드는 중', // 2026-12-14 S-18 처리 중 막대(BusyBar)의 화면 읽기 이름, 제목과 같은 뜻
  exportingSub: '잠시만 기다려 주세요', // [확인 필요] 2026-11-04 처리 중 화면
  exportFailed: '파일을 만들지 못했어요. 잠시 뒤 다시 해 주세요',
  retry: '다시 시도',
  exported: '파일을 저장했어요', // [확인 필요]
  pinWrong: 'PIN이 맞지 않아요', // [확인 필요]
  confirmMe: '확인', // [확인 필요]
  trashCount: (n: number) => `${n}개`,
  analytics: '사용 기록 보내기',
  deleteAccount: '계정 삭제',
  // 파일에 생성일. 이름은 영문(일부 브라우저가 한글·띄어쓰기 이름을 버림)
  fileName: (scope: string, date: string) => `sweetwo-${scope}-${date}.zip`,
  pdfName: (scope: string, date: string) => `sweetwo-${scope}-${date}.pdf`,
  // PDF 요약(25 S-18 ‘내보내기 명세’): ① 자산 요약 ② 연간 요약, A4 세로, 맨 아래 생성일
  pdf: {
    assetsTitle: '자산 요약',
    myAssetsTitle: '내 자산 요약', // [확인 필요] 내 데이터
    net: '순자산',
    assets: '자산 합계', // [확인 필요]
    debts: '부채 합계', // [확인 필요]
    trend: '최근 12개월 순자산', // [확인 필요]
    yearTitle: (y: number) => `${y}년 연간 요약`, // [확인 필요]
    yearSaved: '올해 모은 금액', // 2026-11-08 ADR 0007
    monthly: '월별 모은 금액',
    month: (m: number) => `${m}월`,
    goals: '저축·투자별 모은 금액', // [확인 필요] 2026-12-17(예전 ‘진행’)
    noGoals: '저축·투자가 없어요', // [확인 필요]
    closed: '그만 모음', // [확인 필요]
    made: (date: string) => `만든 날 ${date}`, // [확인 필요]
  },
  ex: {
    joint: '공동',
    partnerSum: (name: string) => `${name}님 합계`,
    files: {
      assets: '자산.csv',
      debts: '부채.csv',
      goals: '저축·투자.csv',
      splits: '월 수입 계획.csv',
      checklists: '월 수입날 확인 목록.csv',
      care: '경조사.csv',
    },
    heads: {
      assets: ['이름', '종류', '명의', '금액', '넣은 원금', '만기일', '공개 범위', '마지막 갱신일'],
      debts: ['이름', '종류', '명의', '잔액', '금리', '월 상환액', '만기일'],
      goals: ['이름', '상태', '매달 모을 금액'],
      splits: ['사람', '항목 종류', '항목 이름', '금액'],
      checklists: ['월', '사람', '항목', '금액', '상태', '체크한 사람', '체크한 날'],
      care: ['날짜', '대상', '구분', '예산', '실제 금액', '낸 곳', '드린 것'],
    },
    // 저금 항목 상태(ADR 0007) [확인 필요]
    goalStatus: { saving: '모으는 중', closed: '그만 모음' },
    lineKinds: {
      saving: '저축·투자',
      fixed: '고정지출',
      living: '생활비',
      custom: '직접 추가',
    } as Record<string, string>,
    checkState: { checked: '체크함', skipped: '못 함', wait: '체크 안 함' } as Record<
      string,
      string
    >,
    careCats: { family: '양가', couple: '우리 둘', wedding: '결혼' } as Record<string, string>, // [확인 필요]
    paidFrom: {
      goal_fund: '저축·투자', // [확인 필요] 옛 값(2026-11-12 QA 11구간 S11-14, ‘목표자금’ 대신)
      living: '생활비',
      personal: '개인 지출',
      wedding_account: '결혼 준비 통장',
      personal_support: '개인 지출(지원)',
    } as Record<string, string>,
  },

  // S-18b 계정 삭제
  deleteMine: (n: number) => `내 명의 항목 ${n}개는 지워져요`,
  deleteSharedGone: '같이 쓰던 데이터도 모두 지워져요',
  deleteWholeSpace: '우리 둘 공간 전체 삭제', // [확인 필요]
  deleteRestore: '30일 안에 다시 로그인하면 복구돼요',
  deleteWith: (p: string) => `${p}로 확인하고 삭제`,
  deleteQ: '계정을 삭제할까요?', // [확인 필요] 확인 Modal 제목
  deleteSection: '계정을 삭제하면', // 2026-12-30 승인 시안: 한 화면 입력 묶음 제목
  deleteConfirm: '계정을 삭제할게요', // 13 15번, 2026-11-12 QA 11구간 D3
  deletedNotice: (md: string) =>
    `계정 삭제 요청을 받았어요. ${md}까지 다시 로그인하면 취소할 수 있어요`,

  // S-19 앱 정보
  about: '앱 정보',
  version: '버전',
  whatsNew: '새 기능 보기',
  terms: '이용약관',
  privacy: '개인정보 처리방침',
  contact: '문의하기',
  myInquiries: '내 문의',
  siteUrl: 'https://sweetwo.kr', // 웹사이트(L-03, L-05, L-06)

  // S-19a 문의하기·내 문의
  categoryLabel: '분류', // [확인 필요]
  categories: {
    account: '계정·로그인',
    couple: '우리 둘 연결', // [확인 필요]
    calc: '저축·투자와 월 수입, 월 수입날 확인 목록', // [확인 필요] 27 AD-06, 2026-11-09
    sync: '동기화',
    billing: '결제·환불',
    privacy: '개인정보',
    etc: '기타',
  } as Record<string, string>,
  bodyLabel: '내용',
  bodyPlaceholder: '어떤 점이 불편했는지 알려 주세요', // [확인 필요] 2026-12-30 승인 시안(예전 보조 “금액이나 계좌번호는 입력하지 않아도 돼요”는 없앰)
  attachApp: '앱 정보 함께 보내기',
  attachAppSub: '앱 버전, OS, 우리 둘 상태. 금액과 메모는 보내지 않아요', // [확인 필요]
  sendInquiry: '보내기',
  inquirySent: (no: string) => `문의 #${no}를 받았어요`,
  inquiryStatus: {
    received: '접수',
    in_progress: '처리 중',
    waiting_user: '답변 도착', // [확인 필요] 사용자 쪽 이름
    done: '완료',
  } as Record<string, string>,
  noInquiries: '보낸 문의가 없어요', // [확인 필요]
  inquiryNo: (no: string) => `문의 #${no}`,
  me2: '나', // [확인 필요] 대화의 내 쪽 이름은 내 닉네임(2026-12-01), 닉네임이 없을 때만 이 말
  agent: '상담원', // [확인 필요]
  reply: '덧붙이기', // [확인 필요]
  replyLabel: '더 알려 줄 내용', // [확인 필요]
  replySent: '보냈어요', // [확인 필요]
  closedNote: '완료된 지 7일이 지나 새 문의로 보내 주세요', // [확인 필요]
  accessAsk: '문의를 확인하려면 동의가 필요해요',
  accessSee: '확인하기', // [확인 필요]
  accessOn: '운영자가 확인하고 있어요',
  accessLeft: (h: number) => `${h}시간 남았어요`,
  accessStop: '지금 그만 보게 하기',
  accessStopped: '이제 운영자는 볼 수 없어요',

  // S-19b 관리자 열람 동의
  access24: '동의하면 24시간만 봐요',
  accessCan: '볼 수 있어요', // [확인 필요] 섹션 이름
  accessCannot: '보지 않아요', // [확인 필요]
  accessRange: '금액은 구간으로',
  accessRaw: '금액이 그대로 보여요',
  accessNever: ['메모', '가족 정보', '사진', '숨긴 항목'], // 25 S-19b 3번(2026-11-12 QA 11구간 S11-09)
  accessScopes: {
    month: '이번 달 화면',
    plan: '월 수입 계획 화면', // 예전 요청 기록 키(2026-11-09 없앤 말 ‘플랜’ 대신)
    close: '월 수입날 확인 목록 화면', // 예전 요청 기록 키(2026-11-09 ‘월말 정리’ → 2026-11-15 ‘월급 전 확인’ → 월급날 확인 목록, 어드민과 같음)
    goals: '월 수입 화면', // [확인 필요] 2026-11-08 ADR 0007 목표 탭 자리(키는 그대로)
    assets: '자산 관리 화면',
    income_spend: '월 수입·지출 화면',
    calendar: '캘린더 화면',
    split: '월 수입 계획 화면', // [확인 필요] 2026-11-24 예전 요청 기록 키(내부 키가 화면에 그대로 보였음)
  } as Record<string, string>,
  accessScopeOther: '그 밖의 화면', // [확인 필요] 2026-11-24 모르는 키는 내부 이름을 보이지 않고 이 말로
  accessYes: '동의해요',
  accessNo: '거절할게요',
  accessDeclined: '거절했어요. 다른 방법으로 도와드릴게요', // [확인 필요]

  // S-22 위젯 설정(26 S-22, 2026-11-24) [확인 필요] 아래 문구 모두 기획서에 이름만 있어 새로 씀
  widgetsTitle: '위젯',
  widgetAmounts: '위젯에 금액 보이기',
  widgetAmountsHelp: '이 기기에만 적용돼요. 금액 가리기 중에는 가려요',
  widgetGoal: '위젯에 보일 저축·투자',
  widgetGoalDefault: '대표 저축·투자',
  widgetGoalDefaultSub: '홈 같이 모으기의 첫 칸을 보여 줘요',
  // 2026-12-17 사용자 결정(모은 금액까지 없앰): 고를 때 보조 줄은 매달 모을 금액
  widgetGoalSub: (won: string) => `매달 ${won}`,
  widgetGoalNone: '모으는 중인 저축·투자가 없어요',
  widgetGoalSaved: '위젯에 보일 저축·투자를 바꿨어요',

  // S-20 도움말
  help: '도움말',
  faq: '자주 묻는 질문',
  faqGroups: '묶음', // [확인 필요] 2026-11-20 칩 줄 화면 읽기 이름
  faqSearch: '자주 묻는 질문에서 찾기', // [확인 필요] 검색 칸
  faqNone: '찾는 답이 없어요',

  // S-15 보안
  security: '보안',
  appLock: '앱 잠금',
  changePin: 'PIN 바꾸기',
  pushDenied: '휴대폰 설정에서 알림을 켜 주세요', // [확인 필요] 25 S-14 1번
  openOsSettings: '설정 열기', // [확인 필요] 25 S-14 1번
  touchId: (kind: 'touch' | 'face' | 'fingerprint') =>
    kind === 'fingerprint' ? '지문으로 풀기' : `${kind === 'face' ? 'Face ID' : 'Touch ID'}로 풀기`, // [확인 필요]
  autoLock: '자동 잠금',
  autoLockOptions: { 1: '1분', 5: '5분', 15: '15분', 0: '사용 안 함' } as Record<number, string>,
  currentPin: '지금 PIN을 입력해 주세요', // [확인 필요] 2026-12-30 승인 시안: 바텀 시트 제목
  pinDigits: 'PIN 6자리', // 시트 안 칸 이름표
  devices: '로그인된 기기',
  thisDevice: '지금 이 기기',
  lastUsed: (md: string) => `${md}에 마지막으로 썼어요`, // [확인 필요]
  logoutDevice: '로그아웃',
  logoutAll: '모든 기기에서 로그아웃',
  logoutAllQ: '모든 기기에서 로그아웃할까요?', // [확인 필요] 확인 Modal(2026-11-24)
  logoutAllOk: '로그아웃할게요', // [확인 필요]
  loggedOutDevice: '그 기기에서 로그아웃했어요', // [확인 필요]

  // S-14 알림(2026-11-04 이메일은 자동 예비로만: 이메일 설정 없음)
  push: '푸시 알림',
  pushOffHelp: '알림 센터에서만 볼 수 있어요', // [확인 필요]
  notiTopics: '알림 종류', // [확인 필요]
  mailNote: '계정 보안처럼 꼭 알아야 할 안내는 이메일로도 보내요', // [확인 필요]
  livingCheckSub: (partner: string) => `켜면 ${partner}님도 함께 받아요`,
  groups: {
    plan: '월 수입날 확인 목록',
    partner_change: (name: string) => `${name}님이 바꾼 값`,
    care: '경조사·기념일',
    money: '금융 일정',
    goal: '저축·투자', // [확인 필요]
    invite: '파트너 초대', // [확인 필요]
  },
  partnerChangeSub: '월 수입 계획, 저축·투자 변경은 바로, 나머지는 월요일에 모아서 알려요', // [확인 필요] 2026-11-30 ‘관리 방식’ 없앰(25 S-14 v3)
  cancel: '취소',
  quiet: '방해 금지 시간',
  quietValue: (a: string, b: string) => `${a} ~ ${b}`,
  pushState: (on: boolean) => (on ? '푸시 알림 켜짐' : '꺼짐'), // [확인 필요] S-10 요약

  // S-14a
  quietQ: '알림을 받지 않을 시간을 정해 주세요',
  quietStart: '시작', // [확인 필요]
  quietEnd: '끝', // [확인 필요]
  // S-01~S-03 가이드
  guidesTitle: '가이드 모아보기',
  checklistCount: (done: number, total: number) => `${done}/${total}`, // 2026-11-04 S-01은 제목에 ‘체크리스트’가 있어 숫자만
  checklistStage: (stage: string) => `${stage} 월 수입날 확인 목록`, // [확인 필요] 요소 이름
  forUs: '맞춤 정보', // [확인 필요] 요소 이름
  topics: '주제별 가이드', // [확인 필요] 요소 이름
  steps: '해야 할 일', // [확인 필요] 요소 이름
  sources: '출처', // [확인 필요] 요소 이름
  checked: (date: string) => `확인일 ${date}`,
  doneBy: (name: string) => `${name}님이 완료했어요`,
  markDone: '완료했어요',
  applyToUs: '우리에게 적용하기',
  notAdvice: '입력한 숫자로 계산한 참고 정보예요. 투자·금융 자문이 아니에요', // 31 5-3
  noStage: '지금 단계의 월 수입날 확인 목록이 없어요', // [확인 필요]

  goalsCount: (n: number) => `${n}개`,
  housingOptions: {
    jeonse: '전세',
    monthly_rent: '반전세·월세',
    own: '자가',
    parents: '부모님 집',
    none: '아직 안 구했어요',
  },
  employmentOptions: {
    regular: '정규직',
    contract: '계약직',
    freelance: '프리랜서·사업자',
    resting: '쉬는 중',
  },
  childOptions: {
    within_1y: '1년 안',
    in_1_3y: '1~3년',
    after_3y: '3년 뒤',
    none: '없어요',
    unsure: '아직 모르겠어요',
  },
  askHousing: '지금 어떤 집에 사세요?',
  askEmployment: (name: string) => `${name}님은 어떻게 일하고 계세요?`,
  askChild: '아이 계획이 있으세요?',
  askSplit: '공동 지출 나누는 방식, 괜찮아요?', // [확인 필요] 2026-11-09 ‘같이 쓰는 돈’ 대신
  savedAnswer: '바꿨어요',
  // S-11 프로필 사진
  photo: '프로필 사진',
  photoChange: '사진 바꾸기',
  photoRemove: '사진 지우기',
  /** 지우기 확인창 제목에 쓰는 이름(“사진을 지울까요?”, 2026-12-04) */
  photoThing: '사진',
  photoPick: '사진 고르기',
  photoTooBig: '10MB 이하 사진만 올릴 수 있어요',
  photoBadType: '이 파일은 올릴 수 없어요. 사진 파일을 골라 주세요',

  // ───────── v2.2(2026-11-13, ADR 0009, 25 ‘설정 v2.2’) ─────────
  // S-11c 예약 표시(S-11 월급 줄 아래 회색) [확인 필요]
  salaryScheduled: (y: number, m: number, amount: string) => `${y}년 ${m}월부터 ${amount}`,
  salaryScheduledUntil: (y: number, m: number) => `${y}년 ${m}월까지`,
  cancelChange: '취소',
  salaryChangeCancelled: '월 수입 변경을 취소했어요', // [확인 필요]
  // S-11c 섹션 제목(2026-12-30 사용자 승인 ‘S-11c 개선안’: 질문 대신 짧은 이름)
  salaryTitle: '월 실수령액',
  paydayTitle: '월 수입일',
  // S-11c 2·3(2026-12-30 사용자 승인: 시작 달은 칩 셋, 연·월 한 줄은 없앰, ‘종료월 지정’ 토글)
  fromQ: '이 금액을 언제부터 적용할까요?',
  fromThis: (m: number) => `이번 달(${m}월)`,
  fromNext: (m: number) => `다음 달(${m}월)`,
  fromCustom: '직접 선택',
  fromLabel: '언제부터',
  untilQ: '종료월 지정',
  untilLabel: '언제까지',
  fromPast: '이번 달부터 고를 수 있어요', // [확인 필요]
  untilBefore: '시작하는 달부터 고를 수 있어요', // [확인 필요]
  salaryScheduledToast: (y: number, m: number) => `${y}년 ${m}월부터 바꿀게요`, // [확인 필요]

  // S-13 공개 범위(③ 자산·부채, ④ 순위, 2026-11-30 ①·② 없앰) [확인 필요]
  assetsTitle: '자산·부채',
  assetVis: { all: '모두 보여 주기', sum: '총액만 보여 주기', private: '숨기기' } as Record<
    string,
    string
  >,
  /** 설정 홈(S-10) 공개 범위 줄 값(25 S-10 v3) [확인 필요] */
  assetVisShort: { all: '모두', sum: '총액만', private: '숨기기' } as Record<string, string>,
  assetVisHelp: {
    sum: '항목은 안 보이고 총액에만 더해요',
    private: '파트너에게는 총액에도 안 더해요', // 2026-11-13 H3 [확인 필요]
  } as Record<string, string>,
  assetDefaultNone: '아직 안 골랐어요', // [확인 필요] 처음 자산을 입력하기 전
  // S-13 ④ 자산 순위 같이 보기(스위치·요청 대기·늘 같이 보는 것 안내)는 2026-12-30 ‘순위 개인 동의’로 화면째 없앰

  // S-14 알림 종류(18 P-11 표와 같은 목록, 2026-11-29 P-11과 한 벌: shared/copy.ts notifKinds)
  kinds: sharedCopy.notifKinds,
  kindsHelp: sharedCopy.notifKindsHelp,
  lockScreenNote: '잠금 화면에서는 금액을 늘 가려요', // [확인 필요]
  otherAlerts: '그 밖의 알림', // [확인 필요]

  // S-15 앱 잠금 권장 줄 [확인 필요]
  lockRecommend: '열 때 PIN 6자리를 물어요',

  // S-20 1366 항목(기관 검토 전에는 플래그로 숨김, Q4)
  helpAbuse: '상대가 돈을 통제하거나 위협할 때',
};

/** 시각 이름(“밤 10시”, “아침 8시”) [확인 필요] 0~5시 새벽, 6~11시 아침, 12시 낮, 13~17시 오후, 18~20시 저녁, 21~23시 밤 */
export function hourLabel(h: number) {
  if (h === 0) return '밤 12시';
  if (h < 6) return `새벽 ${h}시`;
  if (h < 12) return `아침 ${h}시`;
  if (h === 12) return '낮 12시';
  if (h < 18) return `오후 ${h - 12}시`;
  if (h < 21) return `저녁 ${h - 12}시`;
  return `밤 ${h - 12}시`;
}

/** 열람 범위 키 → 사용자 말(모르는 키는 내부 이름 대신 ‘그 밖의 화면’, 같은 말은 한 번만). */
export function accessScopeNames(scope: readonly string[]): string[] {
  return [...new Set(scope.map((k) => copy.accessScopes[k] ?? copy.accessScopeOther))];
}
