import { copy } from './copy';

// 알림을 눌러 간 화면 ID(분석 notification_opened landing_screen, 32 4-7). 서버 target 경로 → 기획서 화면 ID
const RULES: [RegExp, string][] = [
  [/^\/$/, 'H-01'],
  [/^\/notifications$/, 'N-02'],
  [/^\/salary\/review(?:\?|$)/, 'W-02'], // 옛 W-05 링크(2026-11-15 없앰)
  [/^\/salary\/items\/[^/?]+\/achieved/, 'W-12'],
  [/^\/(?:salary\/items|goals)\/[^/?]+/, 'W-10'],
  // 옛 분담·묶음 링크(W-01b·W-01c·W-15 계열, 2026-11-30 없앰): W-01로 옮겨 감
  [/^\/salary\/(?:split\/[^?]+|bundles\/)/, 'W-01'],
  // 옛 W-01 주소 /salary/split(routes.tsx SplitRedirect → /salary/plan, 2026-11-18). 예전엔 아래 W-02 규칙에 걸려 W-02로 셌음
  [/^\/salary\/split(?:[?#]|$)/, 'W-01'],
  [/^\/salary\/plan\/[^?#]+/, 'W-01'], // 템플릿 하나(2026-12-03 ADR 0012)
  [/^\/salary\/plan(?:[?#]|$)/, 'W-01t'], // 2026-11-18 별도 화면, 2026-12-03부터 월급 템플릿
  [/^\/salary\/items(?:[?#]|$)/, 'W-01'], // 옛 W-13(2026-11-18 없앰) → W-01 저축·투자 묶음
  [/^\/salary\?(?:.*&)?view=plan/, 'W-01'], // 옛 구간 탭 주소(서버가 보낸 지난 알림)
  [/^\/salary(?:\?|$)/, 'W-02'],
  [/^\/assets\/trend(?:\?|$)/, 'F-01'], // 옛 F-01b(2026-11-30 없앰) → F-01
  [/^\/assets\/items(?:\?|$)/, 'F-02'],
  // 순위(옛 F-08c 동의 요청·결과 알림 /assets/rank/consent/:id도 2026-12-30부터 F-08으로 감)
  [/^\/assets\/rank(?:\/consent(?:\/[^/?]+)?)?(?:\?|$)/, 'F-08'],
  [/^\/assets\/[^/?]+\/matured/, 'F-04a'],
  [/^\/assets\/[^/?]+/, 'F-04'],
  [/^\/assets(?:\?|$)/, 'F-01'],
  [/^\/calendar\/day\//, 'Y-05'],
  [/^\/calendar(?:\/list|\/month)?(?:\?|$)/, 'Y-04'], // 옛 Y-01 주소(2026-11-17 없앰)도 Y-04
  [/^\/settings\/notifications/, 'S-14'],
  [/^\/settings\/me\/email/, 'S-11b'],
  [/^\/settings\/me\/salary/, 'S-11c'],
  [/^\/settings\/visibility/, 'S-10'], // 옛 S-13(2026-12-30 없앰) → 설정 홈
  // 옛 관리 형태 링크(S-11f·S-11j, 2026-11-30 없앰): 요청 확인은 홈, 관리 형태는 S-11로 옮겨 감
  [/^\/settings\/couple\/style\/request\//, 'H-01'],
  [/^\/settings\/couple\/style/, 'S-11'],
  [/^\/settings\/couple\/unlink\/review/, 'S-12d'],
  [/^\/settings\/couple\/reconnect/, 'S-12g'],
  [/^\/settings\/couple\/unlinked/, 'S-12h'],
  [/^\/settings\/couple/, 'S-12'],
  [/^\/settings\/help\/access\//, 'S-19b'],
  [/^\/settings\/help\/inquiries\//, 'S-19a'],
  [/^\/settings\/help/, 'S-20'],
  [/^\/settings\/guides/, 'S-02'],
  [/^\/new-device\//, 'A-08'],
];

export function landingScreen(target: string): string {
  return RULES.find(([re]) => re.test(target))?.[1] ?? 'other';
}

// 알림 줄 시간 옆 이동할 화면 이름(14 N-01 6번, 2026-12-31 승인 시안 “12분 전 · 월 수입 계획”).
// 위 RULES로 고른 화면 ID → 짧은 화면 이름 하나. 표에 없는 화면(알림 화면 자신, 새 기기 확인, 모르는 경로)은
// 이름 없이 시간만. 사람 이름·금액·템플릿 이름·원시 경로는 쓰지 않는다.
const DEST: Record<string, keyof typeof copy.dest> = {
  'H-01': 'home',
  'W-02': 'check',
  'W-01': 'plan',
  'W-01t': 'plan',
  'W-10': 'saving',
  'W-12': 'saving',
  'F-01': 'assets',
  'F-02': 'assets',
  'F-04': 'assets',
  'F-04a': 'assets',
  'F-08': 'rank',
  'Y-04': 'calendar',
  'Y-05': 'calendar',
  'S-14': 'notiSettings',
  'S-02': 'settings',
  'S-10': 'settings',
  'S-11': 'settings',
  'S-11b': 'settings',
  'S-11c': 'settings',
  'S-12': 'settings',
  'S-12d': 'settings',
  'S-12g': 'settings',
  'S-12h': 'settings',
  'S-19a': 'help',
  'S-19b': 'help',
  'S-20': 'help',
};

/** 알림이 열 화면의 짧은 이름. 목적지가 없거나 모르면 null(시간만 보임) */
export function landingName(target: string | null | undefined): string | null {
  if (!target) return null;
  const key = DEST[landingScreen(target)];
  return key ? copy.dest[key] : null;
}
