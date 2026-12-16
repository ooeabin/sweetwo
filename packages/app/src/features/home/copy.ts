import { formatMonthDay } from '@sweetwo/core';
import { whoDid } from '../frame';

// 홈 문구(docs/spec/19-this-month.md ‘홈 v2.2’). 기획서 “ ” 안 문장 그대로. [확인 필요]는 기획서에 문구가 없거나 확인 중인 것.
const ym = (d: string) => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월`;
/** “{이름}님”, 이름(애칭)이 없으면 ‘파트너’ */
const nim = (name: string) => (name ? `${name}님` : '파트너');

export const copy = {
  // 시작한 사람을 기다림(상태 변형 4)
  homeTitle: '홈', // 2026-11-03 넓은 창 제목 줄(다른 메뉴와 같음)
  hubLabel: '한눈에 보기', // [확인 필요] 2026-11-09 홈 상자 묶음 이름(화면 읽기용)
  // H-10 같이 모으기 [모두 확인 필요]
  together: '같이 모으기',
  /** 연결을 끊고 혼자 쓸 때 같은 상자 제목(2026-12-07 ADR 0013 결정 8) */
  alone: '저축·투자',
  dday: (n: number) => `결혼식 D-${n}`,
  ddayToday: '결혼식 D-day',
  weddingDateAsk: '결혼식 날짜 알려 주기',
  remain: (deadline: string, amount: string) => `${ym(deadline)}까지 ${amount} 더 필요해요`,
  remainPercent: (deadline: string) => `${ym(deadline)}까지`,
  /** C안 문장 한 줄(2026-11-26 사용자 결정 ‘같이 모으기 C안’): “목표까지 {남은 금액} 남았어요”, 금액만 강조 */
  leftLead: '목표까지 ',
  leftTail: ' 남았어요',
  /** C안 목표 금액이 없을 때 문장(2026-11-26) */
  monthSaved: (amount: string) => `이번 달 +${amount} 모았어요`,
  doneBadge: '다 모았어요',
  seeAll: '저축·투자 모두 보기',
  emptyAsk: '무엇을 같이 모을까요?',
  /** 빈 상태에 상대 저금 권유가 있을 때 칩(2026-11-14 R4) */
  inviteJoin: '같이 모을게요', // [확인 필요]
  emptyAdd: '모으기 시작하기', // [확인 필요] 2026-11-18 H-10 빈 상태 버튼(예전 ‘+ 저축·투자 추가’, O-60과 같은 말)
  emptyCustom: '직접 정하기', // [확인 필요] 2026-11-18 H-10 빈 상태 맨 끝 칩(W-11a를 이름 칸 빈 채로 엶)
  widgetAmount: (won: string) => `${won} 모았어요`, // [확인 필요] 26 WG-01 S-22 ‘위젯에 금액 보이기’를 켰을 때 한 줄
  widgetSaving: '모으는 중', // [확인 필요] 26 WG-01 목표 금액이 없고 금액 가림
  /** 화면 읽기 문장 하나(“같이 모으기, 결혼 비용, 3,100만 원, 목표 금액의 62%, …”) */
  togetherLabel: (parts: string[], title = '같이 모으기') =>
    [title, ...parts].filter(Boolean).join(', '),
  targetPctLabel: (pct: number) => `목표 금액의 ${pct}%`,

  // H-11 이번 달 한 줄 [모두 확인 필요]
  monthFirst: (date: string) => `${formatMonthDay(date)} 첫 월 수입날에 확인해요`,
  monthFirstNoDate: '첫 월 수입날에 확인해요',
  monthDone: (start: string, kind: 'all' | 'mixed') =>
    `${formatMonthDay(start)} 월 수입, ${kind === 'all' ? '계획대로 됐어요' : '확인을 마쳤어요'}`,
  untilNext: (n: number) => `다음 월 수입날까지 ${n}일`,
  // 2026-12-15 사용자 제보 “오늘 월 수입날 아님” + “확인할 게 2개 있어요는 별로다, 확인할 건 2개 이런 식이”:
  // ADR 0014로 다가오는 사이클 목록을 **미리** 만들어 월 수입날 전에도 이 띠가 뜬다. 그때는 월 수입날이라고
  // 하지 않고 날짜를 말한다. 개수는 ‘확인할 항목 n건’으로(2026-12-16 사용자 결정, 같은 날 ‘확인할 건 n개’에서 다시 다듬음)
  monthPayday: (n: number) => `월 수입날이에요. 확인할 항목 ${n}건`,
  monthBefore: (start: string, n: number) => `${formatMonthDay(start)} 월 수입, 미리 확인할 항목 ${n}건`,
  monthAutoOnly: '이번 달은 자동으로 나가는 것뿐이에요',
  autoNext: (day: number, n: number) => `${day}일에 ${n}개 나가요`,
  monthReview: (start: string, n: number) => `${formatMonthDay(start)} 월 수입, 확인할 항목 ${n}건`,
  lateLeft: (n: number) => `지난달 확인할 항목 ${n}건`,
  goView: '보기',
  goCheck: '확인하기',

  // H-06 할 일 띠 v2.2 [모두 확인 필요]
  taskReconnect: (name: string) => `${whoDid(name)} 다시 연결하자고 했어요`,
  taskRank: (name: string) => `${whoDid(name)} 자산 순위를 같이 보자고 해요`,
  // [확인 필요] 19 띠 5a(2026-11-16 5차 검토 B5): 혼자 쓸 때 입력한 자산을 연결할 때 숨겨 두고 한 번 물음
  taskAssetShare: (name: string) => `혼자 쓸 때 입력한 자산을 ${nim(name)}에게 어떻게 보여 줄까요?`,
  taskSalaryChanged: '월 수입이 바뀌었어요. 월 수입 계획을 다시 맞춰 볼까요?',
  // 2026-12-14 UX 라이팅 점검: ‘완성해 볼까요’는 무엇이 미완성인지 안 보여 아직 정하지 않은 금액을 넣는다.
  // 금액은 원 단위 전체 표기(짧은 표기는 허용된 자리만, 11 공통 6장)
  // 2026-12-15 사용자 결정 ‘쓸지 → 사용할지’(앱 공통)
  taskFirstSaving: (left: string) => `아직 정하지 않은 ${left}, 어디에 사용할지 정해 볼까요?`,
  taskFirstSavingPlain: '월 수입 계획을 세워 볼까요?',
  // 띠 둘 → 한 띠(2026-11-16 4차 검토) [확인 필요]
  tasksCount: (n: number) => `할 일 ${n}개`, // [확인 필요]
  tasksTitle: '할 일', // [확인 필요] 목록 시트 제목
  // 띠 5c(2026-11-20): 홈을 열면 W-12로 넘어가던 것을 대신함 [확인 필요]
  taskGoalAchieved: (name: string) => `${name} 다 모았어요`, // [확인 필요]
  // 띠 11a(2026-11-20): 모으는 저금이 하나도 없는데 그만 모은 것이 있을 때 [확인 필요]
  taskNextGoal: '다음엔 뭘 모을까요?', // [확인 필요]
  taskAutoPick: '자동으로 나가는 걸 골라 주세요',
  taskPush: '월 수입날 아침에 알려 드릴까요?',
  taskPushNoDate: '경조사 일주일 전에 알려 드릴까요?',
  taskNextSaving: (name: string) => `‘${name}’ 기한이 지났어요. 다음엔 뭘 같이 모을까요?`,
  taskReconcile: '통장 잔액과 모은 금액을 맞춰 볼까요?',
  taskInvite: '같이 모을 사람을 초대해 보세요',
  inviteNow: '초대하기',
  // 띠 5b 월급날 확인(2026-11-17): 문장은 위 monthPayday·monthReview·lateLeft, 이동 글자는 goCheck

  // H-15 월급 상자 ‘월급 계획 템플릿’ 줄 값(예전 H-07 타일 내용), H-08 캘린더 타일
  payday: (d: number) => `${d}일`,
  paydayLast: '말일',
  leftover: (amount: string) => `미계획 ${amount}`, // 2026-11-13 H-07, 2026-11-17 월급 상자 ‘월급 계획 템플릿’ 줄 보조, 2026-11-23 짧은 자리 규칙 ‘미계획’(예전 “미계획 금액 20만 원”)
  leftoverLabel: '미계획', // 계획 템플릿 카드의 작은 이름말
  // 2026-11-26 사용자 결정: 계획이 월급을 넘으면 “월급보다 300,000원 많아요”(금액만 danger, W-01 요약 문장과 같은 말, 예전 “…이 모자라요”)
  over: ['월 수입보다 ', ' 많아요'] as const,
  overText: (amount: string) => `월 수입보다 ${amount} 많아요`,
  calendarTile: '캘린더',
  /** H-08 보조 줄(2026-11-24 구역 4: 일정 이름 + D-day “{이름} D-2”, H-16과 같은 첫 항목, 당일 “{이름} 오늘”, 없음 null) [확인 필요] */
  nextSchedule: (next: { name: string; days: number } | null) =>
    next === null
      ? '기념일을 입력해 보세요' // 2026-11-25 사용자 확정(예전 “다가오는 일정이 없어요”)
      : next.days === 0
        ? `${next.name} 오늘`
        : `${next.name} D-${next.days}`,
  /** H-16 다가오는 날 상자 머리(2026-11-20) [확인 필요] */
  upcomingTitle: '다가오는 날',
  ddayShort: (n: number) => (n === 0 ? 'D-day' : `D-${n}`), // [확인 필요]

  // H-04, H-09 작은 타일 [확인 필요]
  assetsTile: '자산 관리',
  /** H-04 값 이름표와 값 아래 작은 줄(2026-11-20) [확인 필요] */
  netLabel: '순자산',
  // 2026-11-18 빈 타일에서 자산을 입력하고 싶게(궁금함, 파트너 소식) [확인 필요]
  // 2026-12-14 UX 라이팅 점검(‘다음 스텝을 알려 주기’): 상태만 말하던 것을 할 일로.
  // 2026-11-26 빈 상태 규칙(설명 대신 행동)과 같은 방향이고, ‘부부’ 같은 말은 쓰지 않는다
  assetsEmpty: '자산을 입력해 볼까요?',
  assetsPartner: (name: string) => `${name}님이 자산을 입력했어요`,
  rankBadge: (pct: number) => `상위 ${pct}%`,
  assetsTileLabel: (net: string, rank: string | null) =>
    `자산 관리, 순자산 ${net}${rank ? `, ${rank}` : ''}`, // 화면 읽기용

  // 맨 위 띠
  unlinkWait: '연결 해제를 기다리고 있어요', // [확인 필요] 요청한 사람
  /** 받은 사람 띠 제목(2026-11-11 D5) */
  unlinkRequested: (name: string) => `${whoDid(name)} 연결 해제를 요청했어요`,
  unlinkOn: (date: string) => `${date}에 해제돼요`, // [확인 필요]
  unlinkCheck: '확인하기',
  mailBounced: '알림 메일이 전달되지 않았어요',
  mailBouncedSub: '알림 이메일 주소를 확인해 주세요',
  mailCheck: '확인하기', // [확인 필요]

  // H-15 월급 상자(2026-11-17, 메뉴 서랍과 같은 이름·순서) [모두 확인 필요]. 줄 이름은 서랍 하위 줄과 똑같이
  salaryBox: '월 수입',
  // 2026-12-14 사용자 결정(레퍼런스 구성): 판 위 두 줄 제목(날짜 태그는 같은 날 뺐다)
  // 2026-12-14 사용자 결정 “버튼 위쪽 멘트는 이 기능에 대한 쉬운 설명으로”: 상태 값이 아니라
  // 이 영역이 무엇을 하는 곳인지 한 문장으로(값은 아래 두 버튼이 말한다). W-02 안내 3줄과 같은 말씨
  heroTitle: '월 수입 계획을 세우고,\n한눈에 체크하기', // 2026-12-14 사용자 문구(‘한눈에’ 붙여 씀)
  rowMonth: '이번 달 체크', // 2026-12-14 사용자 결정(짧게, 예전 ‘이번 달 수입 체크’)
  rowPlan: '월 수입 계획 템플릿', // 2026-12-03 ADR 0012: 서랍 줄 이름과 같게(예전 ‘월급 계획 템플릿’)
  // 카드 안 주 버튼(2026-12-15 사용자 결정 “프라이머리 버튼을 체크·템플릿 영역 각각 안에 두라고”).
  // 템플릿 버튼은 **늘 같은 말**(같은 날 사용자 결정 “템플릿 보관함으로 하자 공통으로”): 예전 ‘템플릿 만들기’ /
  // ‘템플릿 추가하기’는 누르면 보관함(W-01t)으로 가는데 하는 일과 말이 달랐다. 템플릿이 있든 없든 가는 곳이 같다
  cardCta: { check: '체크하러 가기', templates: '템플릿 보관함' },
  // 이번 달 월급 체크 값(H-11 상태를 짧게 줄인 것)
  leftShort: (n: number) => `${n}개 남음`,
  // 2026-12-14 사용자 결정 ‘이 영역 자체를 디자인틱하게’: 주인공 줄의 진행 막대 옆 개수(그림이 아니라 글자로도 전함)
  // 막대 오른쪽 퍼센트(2026-12-15 사용자 결정 “프로그레스바 옆에 작은 오른쪽 영역으로 몇 퍼센트인지”)
  checkPct: (pct: number) => `${pct}%`,
  checkCount: (done: number, total: number) => `${done}/${total} 확인`,
  lateShort: (n: number) => `지난달 ${n}개 남음`,
  doneShort: (kind: 'all' | 'mixed') => (kind === 'all' ? '계획대로 됐어요' : '확인을 마쳤어요'),
  // 2026-12-14 사용자 결정 “월 수입 체크는 건수만, 계획 없을 때는 -”: 확인 목록에 줄이 0개(계획 없음)일 때
  // 긴 행동 문구 대신 ‘-’. 누르면 그대로 W-02(계획 없으면 빈 상태 안내)로 간다
  emptyShort: '아직 확인할 항목이 없어요',
  autoShort: '자동으로 나가요',
  firstShort: (date: string | null) => (date ? `${formatMonthDay(date)}부터` : '첫 월 수입날부터'),
  // 날짜 없는 사람(H-13 기간)을 이 줄에 담음
  periodNoneShort: '수입 추가하기',
  periodEarlyShort: (won: string) => `수입 ${won}`,
  periodBarShort: (inn: string, need: string) => `${inn} / ${need}`,
  periodBarSub: '수입 / 월 수입 계획',
  periodGapShort: (n: number) => `마지막 수입 ${n}일 전`,
};
