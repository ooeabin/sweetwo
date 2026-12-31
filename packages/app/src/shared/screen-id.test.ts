import { describe, expect, it } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { routes } from '../routes';
import { screenIdOf } from './screen-id';

// 경로 표의 모든 화면 주소가 화면 ID를 갖는지(옮김·옛 주소는 빼고), 주소 안 값은 보내지 않는지
const REDIRECTS = new Set([
  '/goals',
  '/goals/:id/*',
  '/salary/split',
  '/salary/done',
  '/salary/review',
  // 2026-11-30 없앤 W-01b·W-01c·W-15·W-15a·묶음 메모·W-12 묶음(ADR 0011) 옛 주소
  '/salary/split/*',
  '/salary/bundles/*',
  '/settings/me/salary-mode',
  '/settings/me/photo', // 옛 S-11e → S-11
  // 2026-12-28 없앤 Y-08 기록·Y-09 선물 기록 옛 주소(사용자 결정 ‘경조사와 선물 기록 개념 다 없애기’)
  '/calendar/day/:id/record/:step?',
  '/calendar/gifts',
  // 2026-12-29 없앤 Y-05 경조사 상세·사용할 금액(사용자 결정 ‘이 화면 이제 없어져야 하지 않니, 알림도’)
  '/calendar/day/:id',
  '/calendar/day/:id/budget',
  // 2026-12-31 없앤 Y-07 전체 화면 일정 추가(사용자 결정 ‘손가락으로 갈 수 없는 화면은 제대로 된 화면이 아님’)
  '/calendar/add/:step?',
  // 2026-11-30 없앤 S-11f·S-11j·S-13p(ADR 0011) 옛 주소
  '/settings/couple/style',
  '/settings/couple/style/request/:id',
  '/settings/visibility/preview',
  // 2026-12-30 없앤 S-13·F-08c(‘순위 개인 동의’) 옛 주소
  '/settings/visibility',
  '/assets/rank/consent/:id?',
  '/assets/trend', // 옛 F-01b(2026-11-30 없앰) → F-01
  '/salary/money-in/:id', // 옛 W-20a 저금에 나눠 넣기(없앰) → W-20b 수입 기록
  // 2026-12-17 없앤 W-12·W-12a·W-12b 달성 흐름 옛 주소 → W-10(2026-12-30 화면 ID 표에서도 뺌)
  '/salary/items/:id/achieved',
  '/salary/items/:id/after',
  '/salary/items/:id/next',
  '/auth/callback',
  '*',
  '/dev/ui',
]);
const allPaths = (rs: RouteObject[]): string[] =>
  rs.flatMap((r) => [...(r.path ? [r.path] : []), ...allPaths(r.children ?? [])]);
const sample = (p: string) =>
  p
    .replace(/\/:[a-z]+\?/gi, '')
    .replace(/:screen/, 'o-31')
    .replace(/:[a-z]+/gi, 'abc');

describe('screenIdOf', () => {
  it.each(allPaths(routes).filter((p) => !REDIRECTS.has(p)))('%s → 화면 ID', (p) => {
    expect(screenIdOf(sample(p))).toMatch(/^[A-Z]-\d{2}[a-z]?$/);
  });
  it('월급 탭은 보기로 나눔', () => {
    expect(screenIdOf('/salary')).toBe('W-02');
    expect(screenIdOf('/salary/plan')).toBe('W-01t'); // 월급 템플릿(2026-12-03 ADR 0012)
    expect(screenIdOf('/salary/plan/s-1')).toBe('W-01'); // 템플릿 하나(영수증)
  });
  it('캘린더 첫 화면은 달력 Y-04(옛 Y-01 주소도), 지난 달 모아보기는 W-21', () => {
    expect(screenIdOf('/calendar')).toBe('Y-04');
    expect(screenIdOf('/calendar/list')).toBe('Y-04');
    expect(screenIdOf('/calendar/month')).toBe('Y-04');
    expect(screenIdOf('/salary/archive')).toBe('W-21');
  });
  it('온보딩·합류는 주소 끝 화면 ID', () => {
    expect(screenIdOf('/onboarding/o-12b')).toBe('O-12b');
    expect(screenIdOf('/join/p-05b')).toBe('P-05b');
  });
  it('id·초대 코드는 결과에 없음', () => {
    expect(screenIdOf('/i/ABCD1234')).toBe('P-01');
    expect(screenIdOf('/salary/items/0b7c3c1e-1111-4222-8333-444455556666/edit/name')).toBe(
      'W-10a',
    );
    expect(screenIdOf('/nope/zzz')).toBeNull();
  });
});
