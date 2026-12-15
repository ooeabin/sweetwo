// 앱 기본 틀 문구(docs/spec/19-this-month.md ‘앱 기본 틀’, 메뉴 서랍, 공지 띠). 기획서 “ ” 안 문장을 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
export const copy = {
  tabMonth: '홈', // [확인 필요] 재기획 탭 이름(19 앱 기본 틀 3번)
  tabSalary: '월 수입', // 2026-11-08 ADR 0007 목표 자리
  tabAssets: '자산 관리',
  tabCalendar: '캘린더',
  search: '검색',
  mask: '금액 가리기',
  noti: '알림',
  notiNew: '알림, 새 알림이 있어요', // [확인 필요] 2026-11-11 새 알림 점이 있을 때 종 이름(화면 읽기용)
  settings: '설정',
  add: '추가',
  // 2026-11-09 좁은 창 홈 머리 ☰와 메뉴 서랍(19 앱 기본 틀 11번) [확인 필요]
  menu: '메뉴',
  menuList: '메뉴 목록', // [확인 필요] 2026-11-11 서랍 안 줄 묶음 nav 이름(화면 읽기용, 대화상자 ‘메뉴’와 다르게)
  home: '홈으로',
  close: '닫기',
  // 2026-11-16 2단 서랍(사용자 결정): 메뉴 3개 + 늘 펼친 하위 줄 [하위 줄 이름 확인 필요]
  drawer: {
    salary: '월 수입',
    salaryMonth: '이번 달 수입 체크', // [확인 필요] 2026-11-17 예전 ‘이번 달 확인’
    salaryPlan: '월 수입 계획 템플릿', // 2026-12-03 사용자 결정(ADR 0012): 템플릿 여러 벌 → 목록 화면 이름이 서랍 줄 이름(예전 ‘월급 계획 템플릿’)
    monthArchive: '지난 달 모아보기', // [확인 필요] 2026-11-17 새 줄(W-21), ‘수입 기록’ 줄은 없앰
    assets: '자산 관리',
    rank: '자산 순위',
    calendar: '캘린더',
    calMonth: '달력',
    gifts: '선물 기록',
    invite: '초대하기',
    notice: '공지',
    noticeNew: '새 공지', // [확인 필요] 서랍 ‘공지’ 줄 새 알림 점의 화면 읽기 글자
    help: '도움말',
    settings: '설정',
    profile: (name: string) => `${name}, 내 정보`,
  },
  me: '설정 열기', // [확인 필요] 아바타 버튼 이름(화면 읽기용)
  saved: '모두 저장됨',
  saving: '저장 중',
  stats: '이번 달 숫자', // [확인 필요] 숫자 타일 묶음 이름(화면 읽기용)
  // 공지 띠(AD-10)
  noticeOpen: '보기', // [확인 필요]
  noticeClose: '닫기', // [확인 필요]
  addSaving: '저축·투자', // [확인 필요] 2026-11-09
  addAsset: '자산·부채',
  addCare: '경조사·기념일',
  cmdPlaceholder: '찾을 화면이나 할 일을 입력해요',
  cmdEmpty: '맞는 결과가 없어요',
  // 검색 아래 키 안내(넓은 창, 2026-11-03)
  cmdKeyMove: '이동', // [확인 필요]
  cmdKeyOpen: '열기', // [확인 필요]
  cmdKeyClose: '닫기', // [확인 필요]
  cmdQuick: '바로 하기',
  cmdCheck: '월 수입날 확인하기',
  cmdSaving: '저축·투자 추가', // [확인 필요] 2026-11-09
  cmdAsset: '자산 추가',
  cmdMask: '금액 가리기',
  cmdUnmask: '금액 보이기',
  cmdLock: '잠그기',
  cmdSavings: '저축·투자',
  cmdAssets: '자산·부채',
  cmdCares: '경조사·기념일',
  offlineTitle: '연결이 끊겼어요',
  offlineBody: '다시 연결되면 이어서 볼 수 있어요',
  offlineCached: '오프라인',
  lastSaved: (at: string) => `마지막 저장 ${at}`,
  // 자산 순위 줄(23 F-01 0번, 2026-11-04. 2026-11-11 홈 순위 줄 1a는 없앰)
  rankQ: '우리 자산은 상위 몇 %일까요?', // [확인 필요]
  rankCheck: '확인하기', // [확인 필요] 앞에 ‘광고’ 표시
  rankAd: '광고',
  rankSeen: (pct: number, open = false) =>
    open ? `우리 자산 상위 ${pct}% 안이에요` : `우리 자산 상위 ${pct}%예요`, // [확인 필요]
  rankSeenMore: (month: number) => `${month}월 기준, 자세히 보기`, // [확인 필요]
  rankStale: (pct: number) => `지난번엔 상위 ${pct}%였어요`, // [확인 필요]
  rankRefresh: '새로 확인하기', // [확인 필요]
  rankAdClosed: '광고를 끝까지 보면 새 순위를 보여 드려요',
  // v2.2(23 F-01 고친 점, 2026-11-13): 첫 결과는 광고 없이, (나) 순위 없음은 또래 중간값 줄(광고 없음)
  rankPeer: '또래 가구 중간값 보기', // [확인 필요]
  rankFailed: '잠시 문제가 생겼어요. 다시 시도해 주세요', // 13 공통 상태 7번
  // 홈 자산 순위 티저(H-17, 2026-12-15 사용자 결정). 순위 숫자는 쓰지 않는다(홈 배지는 설정이 정함)
  // 제목은 두 사람 사이에 맞춰(2026-12-15 사용자 결정 “결혼했으면 부부, 예정이면 예비부부, 연애중은 커플”)
  rankHomeTitle: (who: string) => `우리 ${who} 순위 확인하기`,
  rankHomeWho: { married: '부부', engaged: '예비부부', dating: '커플' } as const,
  // 가려 둔 결과 맛보기: 숫자만 흐리게 보여 준다(진짜 값이 아니라 결과의 ‘모양’)
  rankHomePeek: ['상위 ', '%'] as const,
  rankHomePeekNum: '10',
  // 광고 전 확인창(2026-12-15 사용자 결정 “한번 확인받고 광고로”, 13 공통 상태 14번 예외)
  rankAskTitle: '광고를 보고 순위를 확인할까요?', // [확인 필요]
  rankAskBody: '광고를 끝까지 보면 이번 달 순위를 알려 드려요', // [확인 필요]
  rankAskYes: '광고 보고 확인할게요', // [확인 필요]
  rankAskNo: '다음에 볼게요', // [확인 필요]
};
