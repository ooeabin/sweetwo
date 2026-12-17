import { describe, expect, it } from 'vitest';
import { afterJoinScreen, joinChapter, joinScreens, movedJoinScreen } from './join-step';

// 합류 화면 순서(18 ‘파트너 합류 v3’, 2026-11-30): P-03 → P-05 → P-05b. P-04 형태 확인·P-05c 용돈은 없앰
describe('joinScreens', () => {
  it('P-03 → P-05 → P-05b', () => {
    expect(joinScreens()).toEqual(['p-03', 'p-05', 'p-05b']);
  });
  it('진행 막대 3칸, P-05가 2/3', () => {
    expect(joinChapter('p-03').steps).toEqual({ total: 3, done: 1 });
    expect(joinChapter('p-05').steps).toEqual({ total: 3, done: 2 });
    expect(joinChapter('p-05b').fill).toBe(100);
  });
});

describe('movedJoinScreen', () => {
  it('뺀 화면(P-03a, P-06, P-04)에 멈춘 사람은 P-05로', () => {
    expect(movedJoinScreen('p-03a')).toBe('p-05');
    expect(movedJoinScreen('p-06')).toBe('p-05');
    expect(movedJoinScreen('p-04')).toBe('p-05');
  });
  it('P-05c(용돈)에 멈춘 사람은 P-05b로', () => {
    expect(movedJoinScreen('p-05c')).toBe('p-05b');
  });
  it('뺀 화면이 아니면 null', () => {
    expect(movedJoinScreen('p-05')).toBeNull();
  });
});

describe('afterJoinScreen', () => {
  it('합류를 마치면 바로 P-11 알림 종류(2026-12-17 P-09 모은 금액 없앰)', () => {
    expect(afterJoinScreen()).toBe('p-11');
  });
});
