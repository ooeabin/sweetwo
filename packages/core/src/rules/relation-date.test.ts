import { expect, it } from 'vitest';
import {
  relationDateError,
  relationDatePatch,
  relationDateRange,
  relationDday,
  relationWeddingAsk,
} from './relation-date';

const today = '2026-11-30';

it('연애를 시작한 날 다음 결혼 날짜(16 O-12b): 결혼했어요 = 결혼한 날, 준비 중 = 결혼식, 연애 중 = 없음', () => {
  expect(relationWeddingAsk('married')).toBe('wedding_done');
  expect(relationWeddingAsk('engaged')).toBe('wedding_planned');
  expect(relationWeddingAsk('dating')).toBeNull();
  expect(relationWeddingAsk('living_together')).toBeNull();
  expect(relationWeddingAsk(null)).toBeNull();
});

it('날짜 범위: 결혼식은 내일부터, 나머지는 오늘까지', () => {
  expect(relationDateRange('wedding_planned', today)).toEqual({
    min: '2026-12-01',
    max: '2031-12-31',
    initial: '2026-12-01',
  });
  expect(relationDateRange('dating_start', today).max).toBe(today);
  expect(relationDateError('wedding_planned', today, today)).toBe('future_only');
  expect(relationDateError('wedding_planned', '2026-12-01', today)).toBeNull();
  expect(relationDateError('wedding_done', '2026-12-01', today)).toBe('past_only');
  expect(relationDateError('dating_start', today, today)).toBeNull();
});

it('저장 값: 연애를 시작한 날과 결혼 날짜는 따로', () => {
  expect(relationDatePatch('dating_start', '2024-03-02')).toEqual({
    dating_start_date: '2024-03-02',
  });
  expect(relationDatePatch('wedding_done', '2025-05-17')).toEqual({
    wedding_date: '2025-05-17',
    wedding_month: null,
    wedding_date_estimated: false,
  });
  expect(relationDatePatch('wedding_planned', null)).toMatchObject({ wedding_date: null });
});

it('홈 머리 D-day(19): 연애를 시작한 날 기준 D+n 하나(그날 = D+1), 없거나 미래면 없음', () => {
  expect(relationDday({ dating_start_date: today }, today)).toBe(1);
  expect(relationDday({ dating_start_date: '2026-11-29' }, today)).toBe(2);
  expect(relationDday({ dating_start_date: '2025-11-30' }, today)).toBe(366);
  expect(relationDday({ dating_start_date: null }, today)).toBeNull();
  expect(relationDday({ dating_start_date: '2026-12-01' }, today)).toBeNull();
});
