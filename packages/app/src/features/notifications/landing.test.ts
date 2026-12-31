import { describe, expect, it } from 'vitest';
import { copy } from './copy';
import { landingName, landingScreen } from './landing';

describe('알림 → 화면 ID(notification_opened landing_screen)', () => {
  it.each([
    ['/', 'H-01'],
    ['/salary', 'W-02'],
    ['/salary?who=u-1', 'W-02'],
    ['/salary/plan', 'W-01t'],
    ['/salary/plan/s-1', 'W-01'],
    ['/salary?view=plan', 'W-01'],
    ['/salary/items?from=home', 'W-01'],
    ['/salary/review?checklist=c-1', 'W-02'],
    ['/salary/items/g-1', 'W-10'],
    ['/salary/items/g-1/achieved', 'W-12'],
    ['/assets/a-1', 'F-04'],
    ['/assets/a-1/matured', 'F-04a'],
    ['/assets', 'F-01'],
    ['/assets/items?side=asset', 'F-02'],
    ['/assets/items?grp=cash', 'F-02'],
    ['/assets/trend', 'F-01'],
    ['/calendar/day/c-1', 'Y-05'],
    ['/calendar/list', 'Y-04'],
    ['/calendar', 'Y-04'],
    ['/settings/me/email', 'S-11b'],
    ['/settings/couple/unlink/review', 'S-12d'],
    ['/settings/couple', 'S-12'],
    ['/settings/help', 'S-20'],
    ['/settings/help/access/r-1', 'S-19b'],
    ['/new-device/s-1', 'A-08'],
    ['/notifications', 'N-02'],
    ['/salary/split', 'W-01'], // 실제로는 /salary/plan으로 넘어감(SplitRedirect)
    ['/salary/split?who=u-1', 'W-01'],
    ['/salary/split/new', 'W-01'],
    ['/salary/split/s-1', 'W-01'],
    ['/salary/bundles/b-1/notes', 'W-01'],
    ['/settings/couple/style/request/r-1', 'H-01'],
    ['/settings/couple/style', 'S-11'],
    ['/settings/visibility/preview', 'S-10'],
    ['/settings/visibility', 'S-10'],
    ['/assets/rank', 'F-08'],
    ['/assets/rank/consent/r-1', 'F-08'],
    ['/settings/couple/reconnect', 'S-12g'],
    ['/somewhere', 'other'],
  ])('%s → %s', (t, id) => expect(landingScreen(t)).toBe(id));
});

// 14 N-01 6번(2026-12-31 승인 시안): 시간 옆 이동할 화면 이름. 모르거나 목적지가 없으면 시간만
describe('알림 → 이동할 화면 이름(줄 시간 옆)', () => {
  it.each([
    ['/salary/plan', '월 수입 계획'],
    ['/salary/plan/0b5c1a2e-0000-4000-8000-000000000001', '월 수입 계획'],
    ['/salary', '수입 체크'],
    ['/salary/items/g-1', '저축·투자'],
    ['/assets', '자산 관리'],
    ['/assets/a-1/matured', '자산 관리'],
    ['/assets/rank', '자산 순위'],
    ['/calendar', '캘린더'],
    ['/calendar/day/c-1', '캘린더'],
    ['/', '홈'],
    ['/settings/notifications', '알림 설정'],
    ['/settings/couple', '설정'],
    ['/settings/help/inquiries/q-1', '도움말'],
  ])('%s → %s', (t, name) => expect(landingName(t)).toBe(name));

  it.each([['/notifications'], ['/new-device/s-1'], ['/somewhere'], [''], [null], [undefined]])(
    '%s → 이름 없음',
    (t) => expect(landingName(t)).toBeNull(),
  );

  it('시간만 또는 “시간 · 화면 이름”, 원시 경로는 보이지 않음', () => {
    expect(copy.meta('12분 전', landingName('/salary/plan'))).toBe('12분 전 · 월 수입 계획');
    expect(copy.meta('2일 전', landingName('/assets'))).toBe('2일 전 · 자산 관리');
    expect(copy.meta('9월 22일', landingName('/calendar'))).toBe('9월 22일 · 캘린더');
    expect(copy.meta('방금', landingName('/somewhere/raw'))).toBe('방금');
    for (const v of Object.values(copy.dest)) expect(v).not.toMatch(/[/?=]/);
  });
});
