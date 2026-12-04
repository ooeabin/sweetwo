// 여러 기능이 같이 쓰는 공통 상태 문구(docs/spec/13-common-states.md)
import { object } from '@sweetwo/core';

export const sharedCopy = {
  /**
   * 알림 종류 이름(P-11 알림 종류 골라 켜기, S-14 알림 설정이 같이 씀, 18 P-11 표, 2026-11-29 두 벌을 하나로) [확인 필요]
   */
  notifKinds: {
    care: '경조사가 다가올 때', // 2026-11-13 UX B(예전 ‘경조사 일주일 전’은 D-30 알림과 안 맞음)
    payday: '월급날 확인할 게 있을 때',
    achieved: '같이 모으기를 다 모았을 때',
    shared_change: (name: string) => `${name ? `${name}님이` : '파트너가'} 같이 쓰는 걸 바꿨을 때`,
    my_allowance: '내 용돈이 바뀌었을 때',
    progress_news: '진행 소식',
    month_us: '매달 우리 둘 소식', // [확인 필요] 3차 검토 D3
  },
  /** 알림 종류 보조 줄(2026-11-13 UX B, 18 P-11 표) [확인 필요] */
  notifKindsHelp: {
    care: '한 달 전, 일주일 전에 알려 드려요',
    progress_news: (paydayNone: boolean) =>
      paydayNone
        ? '매달 1일, 저축·투자가 얼마나 모였는지 알려 드려요'
        : '확인할 게 없는 달 월급날, 저축·투자가 얼마나 모였는지 알려 드려요',
    // [확인 필요] 3차 검토 D3
    month_us: (paydayNone: boolean) =>
      paydayNone
        ? '매달 1일, 모은 금액과 다가올 일정을 알려 드려요'
        : '월급날 다음 날, 모은 금액과 다가올 일정을 알려 드려요',
  },
  // 이름 칩 묶음(shared/name-chips.tsx) ‘자주 쓰는 것’·‘추천’ 아래 나머지 묶음 펼치기(19·20·23)
  chipMore: '더 보기', // [확인 필요]
  chipLess: '접기', // [확인 필요]
  chipTopics: '주제', // [확인 필요] 주제 밑줄 탭 화면 읽기 이름(2026-12-02)
  /** 13 공통 상태 9번: 인터넷이 없을 때 막힌 동작 */
  needOnline: '인터넷에 연결되면 할 수 있어요',
  /** 13 공통 상태 19번(2026-11-04): 없는 주소, 지워진 항목 */
  notFoundTitle: '찾는 화면이 없어요', // [확인 필요]
  notFoundBody: '지워졌거나 주소가 바뀌었어요', // [확인 필요]
  goHome: '홈으로 가기',
  /** 13 공통 상태 7번: 화면을 그리다 문제가 생겼을 때 */
  errorTitle: '잠시 문제가 생겼어요',
  /** 7번을 Toast 한 줄로(두 줄 카드가 없는 자리, 2026-11-16 문구 리뷰) */
  errorToast: '잠시 문제가 생겼어요. 다시 시도해 주세요',
  retry: '다시 시도',
  /** 13 공통 상태 10번: 저장 실패(되돌리기 등 결과 알림이 없던 동작, 2026-11-06) */
  saveFailed: '저장하지 못했어요',
  /** 13 공통 상태 12번(15 A-01과 같은 문구, 2026-11-10): 보기만 모드에서 저장하려 할 때 */
  readOnly: '지금 버전으로는 저장할 수 없어요',
  updateNow: '지금 업데이트',
  /**
   * 확인창 기준(2026-12-04 사용자 결정 “항목 지우거나 화면 떠나면 항상 확인. 토스트 되돌리기는 전부 없앰”,
   * 13 공통 상태 14·15번): 지우기와 입력하다 떠나기는 늘 Modal로 묻고, 되돌리기 Toast는 없다.
   */
  removeQ: (name: string) => `${object(name)} 지울까요?`,
  /** 이름을 모를 때(줄 이름이 비었을 때) */
  removeQPlain: '지울까요?',
  removeYes: '지울게요',
  removeNo: '그대로 둘게요',
  /** 휴지통으로 가는 지우기(30일 안에 설정 › 휴지통에서 되살릴 수 있음) */
  removeTrashBody: '휴지통에서 30일 안에 되살릴 수 있어요',
  /** 되돌릴 수 없는 지우기 */
  removeForeverBody: '지우면 되돌릴 수 없어요',
  /** 입력하다 화면을 떠날 때(머리 ‹·✕) */
  leaveTitle: '그만둘까요?',
  leaveBody: '입력한 내용은 저장되지 않아요',
  leaveYes: '그만둘게요',
  leaveNo: '이어서 쓸게요',
  leaveLabel: '그만두기',
  /** 11 8·9장: 금액 가리기 중 화면 읽기는 금액을 이 말로(“•••” 대신, 2026-11-12) */
  maskedAmount: '가려진 금액',
  /**
   * 마케팅 수신 동의·거부 결과 통지(31 5-1, 2026-11-10). 날짜 + 동의·거부 + 보낸 곳. 알림 센터에도 같은 기록(서버)
   * [확인 필요]
   */
  marketingResult: (agreed: boolean, date: string) =>
    agreed
      ? `${date} sweeTwo 마케팅 정보 받기에 동의했어요`
      : `${date} sweeTwo 마케팅 정보를 받지 않기로 했어요`,
};
