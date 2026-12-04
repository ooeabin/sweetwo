// 월급 탭 경로(20). 월급 탭 첫 화면 = W-02 ‘이번 달 월급 체크’(/salary).
// 2026-12-03(ADR 0012): /salary/plan은 월급 템플릿(W-01t), 템플릿 하나하나가 /salary/plan/:id(W-01 영수증).
// 옛 링크와 ‘지금 쓰는 계획으로’는 /salary/plan/current가 이번 달 템플릿으로 넘긴다(쿼리·해시 그대로)
export const salaryPaths = {
  templates: '/salary/plan', // W-01t 월급 템플릿(서랍·홈 월급 상자 줄)
  plan: '/salary/plan/current', // W-01 이번 달 쓰는 템플릿 영수증
  planOf: (id: string) => `/salary/plan/${id}`, // W-01 그 템플릿 영수증
  checklist: '/salary', // W-02
  archive: '/salary/archive', // W-21 지난 달 모아보기(2026-11-17)
  line: (id: string) => `/salary/lines/${id}`, // W-01d 지출 줄 상세(2026-12-04)
};

/** W-01 주소: 사람 탭(각자, who), 처음에 열 저금 줄 금액 시트(line = 저금 항목 id) */
export const planPath = (o: { who?: string | null; line?: string | null } = {}) => {
  const q = new URLSearchParams();
  if (o.who) q.set('who', o.who);
  if (o.line) q.set('line', o.line);
  const s = q.toString();
  return `${salaryPaths.plan}${s ? `?${s}` : ''}`;
};

/** W-01 ‘저축·투자’ 묶음으로 스크롤(옛 W-13 저금 목록 주소 /salary/items의 새 자리, 2026-11-18). from = 분석 entry */
export const savingListPath = (from?: 'checklist' | 'home' | 'split' | 'direct') =>
  `${salaryPaths.plan}${from ? `?from=${from}` : ''}#saving`;

// 저금 항목(20 W-10~W-12, ADR 0007)
export const savingPaths = {
  list: `${salaryPaths.plan}#saving`, // W-13 저금 목록은 없앰(2026-11-18) → W-01 저축·투자 묶음. 옛 /salary/items는 넘김
  add: '/salary/items/new', // W-11a~d
  item: (id: string) => `/salary/items/${id}`, // W-10
  edit: (id: string, field: 'name' | 'amount' | 'deadline' | 'monthly' | 'memo') =>
    `/salary/items/${id}/edit/${field}`, // W-10a(monthly = 매달 금액, 2026-11-09 round 3)
  achieved: (id: string) => `/salary/items/${id}/achieved`, // W-12
  after: (id: string) => `/salary/items/${id}/after`, // W-12a
};

// v2.2 같이 모으기와 돈 기록(20 ‘월급 탭 v2.2’, PR 10). 서버 알림 링크와 core pickTopTask가 같은 주소를 씀
export const togetherPaths = {
  adjust: (id: string) => `/salary/items/${id}/adjust`, // W-10b
  next: (id: string) => `/salary/items/${id}/next`, // W-12b
  notes: (id: string) => `/salary/items/${id}/notes`, // W-14(저금)
  note: (id: string, note: string) => `/salary/items/${id}/notes/${note}`, // W-14a(note = 'new' 또는 메모 id)
  moneyIn: '/salary/money-in', // W-20
  distribute: (id: string) => `/salary/money-in/${id}`, // W-20a
  moneyInList: '/salary/money-in/list', // W-20b 수입 기록(고치기·지우기, 2026-11-14)
  moneyInEdit: (id: string) => `/salary/money-in?edit=${encodeURIComponent(id)}`, // W-20 고치기
};
