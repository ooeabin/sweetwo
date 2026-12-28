import { describe, expect, it } from 'vitest';
import { copy } from './copy';

// 홈 타일·카드 보조 줄 문구(19 H-04·H-08·H-10, 2026-11-20)
describe('홈 보조 줄', () => {
  it('H-04 이름표 “순자산” + 값(2026-11-23 바탕 기준: 자산·부채 줄은 없앰)', () => {
    expect(copy.netLabel).toBe('합산 순자산');
  });
  it('H-08 일정 아래 날짜와 남은 날', () => {
    expect(copy.nextSchedule('2026-10-14', 8)).toBe('10월 14일 · D-8');
    expect(copy.nextSchedule('2026-10-14', 0)).toBe('10월 14일 · 오늘');
    expect(copy.noSchedule).toBe('기념일을 입력해 보세요');
  });
  it('H-15 연결 상태와 이름에 맞춰 월 수입 제목을 쓴다', () => {
    expect(copy.heroTitle('예빈', '찬우', true)).toBe('예빈과 찬우의 월 수입');
    expect(copy.heroTitle('찬우', '', true)).toBe('우리의 월 수입');
    expect(copy.heroTitle('찬우', '', false)).toBe('내 월 수입');
  });
  it('H-10 칸은 이름 + 매달 금액(2026-12-17 모은 금액 없앰)', () => {
    expect(copy.monthlyAmount('300,000원')).toBe('매달 300,000원');
  });
  it('H-16 머리', () => {
    expect(copy.upcomingTitle).toBe('다가오는 날');
    expect(copy.ddayShort(8)).toBe('D-8');
  });
});
