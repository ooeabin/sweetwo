// 알림 센터 문구(docs/spec/14-notifications.md N-01~N-03, 디자인 NotificationPanel). 기획서 “ ” 안 문장을 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
export const copy = {
  title: '알림',
  readAll: '모두 읽음',
  settings: '알림 설정',
  pickKinds: '알림 종류 고르기', // [확인 필요] 2026-11-25 알림이 거의 없을 때 목록 아래 다음 행동 → 알림 설정
  close: '닫기', // [확인 필요] 화면 읽기용
  back: '뒤로',
  empty: '새 알림이 없어요',
  targetDeleted: '지워진 항목이에요',
  targetHidden: '지금은 볼 수 없는 항목이에요',
  // 14 N-01 6번(2026-12-31 승인 시안): 기간 묶음 제목(오늘·이번 주·이전)은 없앰. 시간 옆 이동할 화면 이름
  // 2026-12-31 사용자 결정 ‘점 말고 다르게’: 띄운 가운데 점 대신 쉼표(“12분 전, 월 수입 계획”, 수입 기록 보조 줄 “12월 17일, 자동”과 같은 꼴)
  meta: (time: string, dest: string | null) => (dest ? `${time}, ${dest}` : time),
  dest: {
    home: '홈',
    check: '수입 체크',
    plan: '월 수입 계획',
    saving: '저축·투자',
    assets: '자산 관리',
    rank: '자산 순위',
    calendar: '캘린더',
    notiSettings: '알림 설정',
    settings: '설정',
    help: '도움말',
  },
  // 14 N-01·N-02 R-08(2026-11-13): 같이 쓰는 것 변경 알림 줄 아래
  revert: '이전 값으로 돌리기', // [확인 필요]
  reverted: '이전 값으로 돌렸어요', // [확인 필요]
  revertGone: '그 뒤에 또 바뀌어서 이전 값으로 돌릴 수 없어요',
  revertFailed: '돌리지 못했어요. 다시 시도해 주세요', // [확인 필요]
  retry: '다시 시도',
  offline: '연결되면 새 알림을 받아요',
  unread: '새 알림', // [확인 필요] 화면 읽기용
  // N-04 공지 화면(2026-11-16, 기획서 14 N-04). 모두 [확인 필요]
  noticesTitle: '공지', // [확인 필요]
  noticesEmpty: '지금은 공지가 없어요', // [확인 필요]
  noticesNew: '새 공지', // [확인 필요] 화면 읽기용
  noticesNoBody: '자세한 내용은 없어요', // [확인 필요]
  noticesEnded: '끝난 공지', // [확인 필요] 지난 공지 줄 보조 글자 앞
};
