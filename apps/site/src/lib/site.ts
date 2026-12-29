import { inviteCopy } from './invite-copy';

// 웹사이트 주소와 문구(docs/spec/28-website.md). 기획서 “ ” 안 문장을 그대로, 해요체.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
export const URLS = {
  // 스토어 앱 페이지(28 공통 ‘주소’). App Store 주소는 앱을 등록해야 정해져 빌드 환경 변수로 [확인 필요]
  appStore:
    (import.meta.env.PUBLIC_APP_STORE_URL as string | undefined) ?? 'https://apps.apple.com/kr/',
  playStore:
    (import.meta.env.PUBLIC_PLAY_STORE_URL as string | undefined) ??
    'https://play.google.com/store/apps/details?id=kr.sweetwo.app',
  status: 'https://status.sweetwo.kr',
  help: 'mailto:help@sweetwo.kr',
  privacyMail: 'mailto:privacy@sweetwo.kr',
};

export const CATCH = '둘이서 만드는 달콤한 자산파이';

export const t = {
  title: (page: string) => `${page} - sweeTwo`,
  landingTitle: `sweeTwo | ${CATCH}`,
  landingDesc: `${CATCH}. 월 수입날 정한 대로 나눴는지 확인하고, 모은 금액을 같이 보는 두 사람의 돈 관리 앱이에요.`, // [확인 필요] 기능 설명 1문장
  faq: '자주 묻는 질문',
  getApp: '앱 받기',
  heroLead: '월 수입날 정한 대로 나눴는지 확인하고, 모은 금액을 같이 봐요',
  // 스토어 배지 자리(공식 배지 이미지를 넣기 전까지 글자 버튼)
  appStore: 'App Store에서 받기',
  googlePlay: 'Google Play에서 받기',
  // [확인 필요] 기능 4개(28 L-01 3번)
  features: [
    { title: '저축·투자', body: '목표 금액을 정하면 얼마나 모았는지 한눈에 봐요' }, // [확인 필요] 2026-11-09 ‘저금 항목’ 대신
    {
      title: '월 수입 계획과 월 수입날 확인 목록',
      body: '월 수입을 어디에 얼마씩 보낼지 한 번 정하고, 월 수입날 보냈는지 확인만 해요',
    },
    { title: '한눈에 순자산', body: '통장, 투자, 집, 대출을 입력하면 순자산을 보여 드려요' },
    { title: '둘이 같이', body: '초대 코드 하나로 같이 쓰고, 누가 고쳐도 서로 바로 알 수 있어요' },
  ],
  featuresTitle: '이렇게 써요', // [확인 필요] 구획 제목
  howTitle: '둘이 쓰는 법', // [확인 필요] 구획 제목
  how: ['한 사람이 시작해요', '초대 코드로 합류해요', '월 수입날 같이 확인해요'], // [확인 필요]
  safeTitle: '안심하고 써요', // [확인 필요] 구획 제목
  safe: [
    { icon: 'pencil', text: '직접 입력해요, 통장을 연결하지 않아요' },
    { icon: 'shield-check', text: '계좌번호와 카드번호를 받지 않아요' },
    { icon: 'house', text: '국내 서버에 보관해요' },
    { icon: 'lock', text: '메모와 가족 정보는 한 번 더 암호화해요' },
  ],
  seeAll: '전체 보기',
  foot: {
    terms: '이용약관',
    privacy: '개인정보처리방침',
    help: '고객센터',
    status: '상태 페이지',
    contact: '고객센터 help@sweetwo.kr',
    privacyOfficer: '개인정보 보호책임자 privacy@sweetwo.kr',
    // 사업자 정보(2026-11-26, 개인사업자 누름 2026-11-24 개업). 빈 값인 줄은 하단에 보이지 않음(2026-11-12). 주소는 공개하지 않음(빈 값)
    business: [
      ['상호', '누름'],
      ['대표', '윤예빈'],
      ['사업자등록번호', '503-32-92524'],
      ['주소', ''],
    ] as [string, string][],
    notAdvice: '입력한 숫자로 계산한 참고 정보예요. 투자·금융 자문이 아니에요',
  },

  // 페이지마다 메타 설명 1줄(28 공통 ‘주소’, 2026-11-12) [확인 필요]
  desc: {
    releases: 'sweeTwo 새 버전에서 달라진 점을 버전별로 모았어요',
    terms: 'sweeTwo 이용약관 전문과 이전 버전을 볼 수 있어요',
    privacy: 'sweeTwo 개인정보처리방침 전문과 이전 버전을 볼 수 있어요',
    help: 'sweeTwo 자주 묻는 질문을 찾아보고, 답이 없으면 메일로 물어볼 수 있어요',
    download: 'iPhone과 iPad는 App Store, Android는 Google Play에서 sweeTwo를 받아요',
    invite: '앱을 설치한 뒤 초대 코드를 입력하면 같이 쓸 수 있어요',
  },

  // L-03
  releasesPage: '릴리스 노트',
  releasesTitle: 'sweeTwo 릴리스 노트',
  newFeatures: '새 기능',
  fixed: '고친 것',

  // L-05
  effective: (d: string) => `시행일 ${d}`,
  prevVersions: '이전 버전',
  currentVersion: '지금 버전 보기',

  // L-06
  helpPage: '고객센터',
  searchPlaceholder: '궁금한 걸 검색해 보세요',
  noAnswer: '찾는 답이 없어요',
  noResult: '찾는 답이 없어요. 메일로 물어봐 주세요',

  notFound: '페이지를 찾을 수 없어요', // [확인 필요]
  home: '처음으로', // [확인 필요]

  // 초대 링크
  openApp: '앱으로 열기',
  // [확인 필요] 초대 페이지(28 공통 ‘초대 링크’)
  // 초대 미리보기 제목은 Worker도 쓰므로 환경 변수를 읽지 않는 `invite-copy.ts`에 둔다(2026-12-29)
  invited: inviteCopy.invited,
  invitedSub: '앱을 설치한 뒤 이 코드를 입력해 주세요',
  // [확인 필요] 코드 없이 /i/로 들어옴(2026-11-12)
  invitedNoCode: '앱을 설치한 뒤 받은 초대 코드를 입력해 주세요',
  copyCode: '복사',
  copied: '복사했어요',
  getAndJoin: '앱 받고 합류하기', // [확인 필요] 28 L-07(2026-11-13) 휴대폰 주 버튼

  // 알림 메일 링크(14 ‘센터와 푸시·메일’): 앱이 없으면 안내 + 앱 받기
  openInSweetwo: 'sweeTwo 앱에서 열어 주세요',
  // 로그인 복귀 페이지(15 A-03 5번)
  loginDone: '로그인을 마쳤어요',
  backToApp: 'sweeTwo 앱으로 돌아가요',
  openSweetwo: 'sweeTwo 열기',
};
