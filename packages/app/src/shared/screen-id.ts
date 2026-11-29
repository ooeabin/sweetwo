// 화면 이동 분석(screen_view, ADR 0010, 32 ‘전송 경로’): 주소 → 기획서 화면 ID.
// 주소에 든 id·초대 코드·세션 값은 보내지 않는다(화면 ID만). 표에 없는 주소는 null(보내지 않음).
// 경로 표(routes.tsx)에 화면을 더하면 여기에도 한 줄 더한다(screen-id.test.ts가 모든 경로를 확인).

const ID = '[^/]+';
const TABLE: [RegExp, string][] = [
  [/^\/$/, 'H-01'],
  [/^\/welcome$/, 'O-07'],
  // 월급 탭: W-02(/salary), W-01(/salary/plan)
  [/^\/salary\/split\/new$/, 'W-01b'],
  [new RegExp(`^/salary/split/${ID}$`), 'W-01c'],
  [/^\/salary\/auto-lines$/, 'W-01d'],
  [/^\/salary\/plan$/, 'W-01'], // 2026-11-18 W-01은 별도 화면(옛 W-13 저금 목록 /salary/items는 W-01 저축·투자 묶음으로 넘김)
  [/^\/salary\/items\/new(\/[^/]+)?$/, 'W-11'],
  [new RegExp(`^/salary/items/${ID}/edit/${ID}$`), 'W-10a'],
  [new RegExp(`^/salary/items/${ID}/achieved$`), 'W-12'],
  [new RegExp(`^/salary/items/${ID}/after$`), 'W-12a'],
  [new RegExp(`^/salary/items/${ID}/adjust(/${ID})?$`), 'W-10b'],
  [new RegExp(`^/salary/items/${ID}/next$`), 'W-12b'],
  [new RegExp(`^/salary/items/${ID}/notes$`), 'W-14'],
  [new RegExp(`^/salary/items/${ID}/notes/${ID}$`), 'W-14a'],
  [new RegExp(`^/salary/items/${ID}$`), 'W-10'],
  [/^\/salary\/reconcile$/, 'W-10c'],
  [/^\/salary\/bundles\/new$/, 'W-15'],
  [new RegExp(`^/salary/bundles/${ID}/join$`), 'W-15'],
  [new RegExp(`^/salary/bundles/${ID}/edit(/${ID})?$`), 'W-15a'],
  [new RegExp(`^/salary/bundles/${ID}/notes$`), 'W-14'],
  [new RegExp(`^/salary/bundles/${ID}/notes/${ID}$`), 'W-14a'],
  [new RegExp(`^/salary/bundles/${ID}/achieved$`), 'W-12'],
  [/^\/salary\/money-in$/, 'W-20'],
  [/^\/salary\/money-in\/list$/, 'W-20b'],
  [/^\/salary\/archive$/, 'W-21'],
  [new RegExp(`^/salary/money-in/${ID}$`), 'W-20a'],
  [/^\/assets$/, 'F-01'],
  [/^\/assets\/items$/, 'F-02'], // 2026-11-30 종류 목록(?grp=)
  [/^\/assets\/trend$/, 'F-01b'],
  [/^\/assets\/new(\/[^/]+)?$/, 'F-03'],
  [/^\/assets\/rank$/, 'F-08'],
  [/^\/assets\/rank\/consent(\/[^/]+)?$/, 'F-08c'],
  [/^\/assets\/quick$/, 'F-03q'],
  [/^\/assets\/share$/, 'F-03e'],
  [new RegExp(`^/assets/${ID}/matured(/${ID})?$`), 'F-04a'],
  [new RegExp(`^/assets/${ID}/sold$`), 'F-04b'],
  [new RegExp(`^/assets/${ID}$`), 'F-04'],
  [/^\/calendar(\/list|\/month)?$/, 'Y-04'], // 2026-11-17 Y-01 없앰: 옛 주소도 Y-04
  [/^\/calendar\/add(\/[^/]+)?$/, 'Y-07'],
  [/^\/calendar\/gifts$/, 'Y-09'],
  [new RegExp(`^/calendar/day/${ID}/budget$`), 'Y-05'],
  [new RegExp(`^/calendar/day/${ID}/record(/${ID})?$`), 'Y-08'],
  [new RegExp(`^/calendar/day/${ID}$`), 'Y-05'],
  [/^\/notifications$/, 'N-02'],
  [/^\/notices$/, 'N-04'],
  [/^\/settings$/, 'S-10'],
  [/^\/settings\/me$/, 'S-11'],
  [/^\/settings\/me\/nickname$/, 'S-11a'],
  [/^\/settings\/me\/email$/, 'S-11b'],
  [/^\/settings\/me\/salary$/, 'S-11c'],
  [/^\/settings\/me\/plan-day$/, 'S-11d'],
  [/^\/settings\/me\/photo$/, 'S-11e'],
  [/^\/settings\/me\/marriage$/, 'S-11g'],
  [/^\/settings\/me\/wedding$/, 'S-11h'],
  [/^\/settings\/me\/birth-year$/, 'S-11i'],
  [/^\/settings\/couple$/, 'S-12'],
  [/^\/settings\/couple\/unlink$/, 'S-12a'],
  [/^\/settings\/couple\/unlink\/confirm$/, 'S-12c'],
  [/^\/settings\/couple\/unlink\/review$/, 'S-12d'],
  [/^\/settings\/couple\/reconnect$/, 'S-12g'],
  [/^\/settings\/couple\/unlinked$/, 'S-12h'],
  [/^\/settings\/couple\/style$/, 'S-11f'],
  [new RegExp(`^/settings/couple/style/request/${ID}$`), 'S-11j'],
  [/^\/settings\/visibility$/, 'S-13'],
  [/^\/settings\/visibility\/preview$/, 'S-13p'],
  [/^\/settings\/notifications$/, 'S-14'],
  [/^\/settings\/notifications\/quiet$/, 'S-14a'],
  [/^\/settings\/security$/, 'S-15'],
  [/^\/settings\/data$/, 'S-18'],
  [/^\/settings\/data\/delete$/, 'S-18b'],
  [/^\/settings\/about$/, 'S-19'],
  [/^\/settings\/help$/, 'S-20'],
  [/^\/settings\/help\/inquiry$/, 'S-19a'],
  [/^\/settings\/help\/inquiries(\/[^/]+)?$/, 'S-19a'],
  [new RegExp(`^/settings/help/access/${ID}$`), 'S-19b'],
  [/^\/settings\/trash$/, 'S-21'],
  [/^\/settings\/widgets$/, 'S-22'],
  [/^\/settings\/guides$/, 'S-01'],
  [new RegExp(`^/settings/guides/check/${ID}$`), 'S-02'],
  [new RegExp(`^/settings/guides/read/${ID}$`), 'S-03'],
  [/^\/terms\/update$/, 'A-05r'],
  [new RegExp(`^/new-device/${ID}$`), 'A-08'],
  [/^\/i$/, 'P-01'],
  [new RegExp(`^/i/${ID}$`), 'P-01'],
  [/^\/start$/, 'O-01'],
  [/^\/login$/, 'A-02'],
  [/^\/login\/wait$/, 'A-03'],
  [/^\/signup\/email$/, 'A-04'],
  [/^\/signup\/terms$/, 'A-05'],
  [/^\/lock\/setup$/, 'A-06'],
  [/^\/session-expired$/, 'A-08'],
  [/^\/account\/restore$/, 'A-02'],
];

/** 주소(pathname, search) → 화면 ID. 표에 없으면 null */
export function screenIdOf(pathname: string, search = ''): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  // 옛 구간 탭 주소 /salary?view=plan은 곧바로 /salary/plan으로 넘어가므로 W-01로 셈(W-02 이벤트가 새지 않게)
  if (path === '/salary')
    return new URLSearchParams(search).get('view') === 'plan' ? 'W-01' : 'W-02';
  if (path === '/salary/items') return 'W-01';
  // 온보딩(O-)·합류(P-) 화면은 주소 끝이 화면 ID 소문자(o-31, p-05b)
  const step = /^\/(onboarding|join)\/([op]-\d{2}[a-z]?)$/.exec(path);
  if (step?.[2]) return step[2].charAt(0).toUpperCase() + step[2].slice(1);
  for (const [re, id] of TABLE) if (re.test(path)) return id;
  return null;
}
