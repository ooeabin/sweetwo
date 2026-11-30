import { expect, it } from 'vitest';
import {
  relationDateAsk,
  relationDateError,
  relationDatePatch,
  relationDateRange,
  relationDday,
} from './relation-date';

const today = '2026-11-30';

it('묻는 날짜(16 O-12): 결혼했어요 = 결혼한 날, 준비 중 = 결혼식(미정이면 연애를 시작한 날), 연애 중 = 연애를 시작한 날', () => {
  expect(relationDateAsk('married')).toBe('wedding_done');
  expect(relationDateAsk('engaged')).toBe('wedding_planned');
  expect(relationDateAsk('engaged', true)).toBe('dating_start');
  expect(relationDateAsk('dating')).toBe('dating_start');
  expect(relationDateAsk('living_together')).toBe('dating_start');
  expect(relationDateAsk(null)).toBe('dating_start');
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

it('저장 값: 묻는 날짜 하나만 남김', () => {
  expect(relationDatePatch('dating_start', '2024-03-02')).toEqual({
    wedding_date: null,
    wedding_month: null,
    wedding_date_estimated: false,
    dating_start_date: '2024-03-02',
  });
  expect(relationDatePatch('wedding_done', '2025-05-17')).toMatchObject({
    wedding_date: '2025-05-17',
    dating_start_date: null,
  });
  expect(relationDatePatch('wedding_planned', null)).toMatchObject({
    wedding_date: null,
    dating_start_date: null,
  });
});

it('홈 머리 D-day(19): 결혼한 지 n일째, 결혼식까지 D-n, 만난 지 n일째(시작한 날 = 1일째)', () => {
  const base = { wedding_date: null, dating_start_date: null };
  expect(relationDday({ ...base, marriage_status: 'married', wedding_date: today }, today)).toEqual(
    {
      kind: 'married',
      days: 1,
    },
  );
  expect(
    relationDday({ ...base, marriage_status: 'married', wedding_date: '2025-11-30' }, today),
  ).toEqual({ kind: 'married', days: 366 });
  expect(
    relationDday({ ...base, marriage_status: 'engaged', wedding_date: '2026-12-10' }, today),
  ).toEqual({ kind: 'wedding', days: 10 });
  expect(relationDday({ ...base, marriage_status: 'engaged', wedding_date: today }, today)).toEqual(
    {
      kind: 'wedding',
      days: 0,
    },
  );
  expect(
    relationDday({ ...base, marriage_status: 'engaged', dating_start_date: '2026-11-01' }, today),
  ).toEqual({ kind: 'dating', days: 30 });
  expect(
    relationDday({ ...base, marriage_status: 'dating', dating_start_date: today }, today),
  ).toEqual({ kind: 'dating', days: 1 });
  expect(
    relationDday(
      { ...base, marriage_status: 'living_together', dating_start_date: '2026-11-29' },
      today,
    ),
  ).toEqual({ kind: 'dating', days: 2 });
  // 날짜 없음·미래 날짜면 없음(워드마크)
  expect(relationDday({ ...base, marriage_status: 'married' }, today)).toBeNull();
  expect(relationDday({ ...base, marriage_status: 'dating' }, today)).toBeNull();
  expect(
    relationDday({ ...base, marriage_status: 'dating', dating_start_date: '2026-12-01' }, today),
  ).toBeNull();
  expect(relationDday({ ...base, marriage_status: null }, today)).toBeNull();
  // 결혼식이 지났는데 아직 준비 중: 연애를 시작한 날이 없으면 없음
  expect(
    relationDday({ ...base, marriage_status: 'engaged', wedding_date: '2026-11-01' }, today),
  ).toBeNull();
});
