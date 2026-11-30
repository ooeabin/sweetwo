import { describe, expect, it } from 'vitest';
import { pushKindRows } from './push-kinds';

// 18 ‘P-11 v3’ 표(2026-11-30): 예빈(합류한 사람)이 보는 알림 종류
describe('pushKindRows', () => {
  it('연결됨, 월급 있음: 경조사, 월급날, 다 모았을 때, 같이 쓰는 걸 바꿨을 때, 진행 소식, 이번 달 우리 둘(모두 켬)', () => {
    expect(pushKindRows({ connected: true, hasPlan: true })).toEqual([
      { kind: 'care', on: true },
      { kind: 'payday', on: true },
      { kind: 'achieved', on: true },
      { kind: 'shared_change', on: true },
      { kind: 'progress_news', on: true },
      { kind: 'month_us', on: true },
    ]);
  });
  it('월급 없음: 월급날 없음', () => {
    expect(pushKindRows({ connected: true, hasPlan: false }).map((r) => r.kind)).not.toContain(
      'payday',
    );
  });
  it('미합류·혼자: 같이 쓰는 걸 바꿨을 때·이번 달 우리 둘 없음, 내 용돈은 없음', () => {
    const kinds = pushKindRows({ connected: false, hasPlan: true }).map((r) => r.kind);
    expect(kinds).toEqual(['care', 'payday', 'achieved', 'progress_news']);
  });
});
