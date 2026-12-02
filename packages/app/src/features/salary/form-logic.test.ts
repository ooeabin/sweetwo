import { describe, expect, it } from 'vitest';
import { formHero, lineMode, modeSettings, savingFormReady } from './form-logic';
import { formatWon } from '@sweetwo/core';

const money = (v: number) => formatWon(v);
const text = (h: ReturnType<typeof formHero>) => h.map((l) => l.map((p) => p.text).join(''));

describe('요약 문장', () => {
  it('아무것도 안 골랐으면 자리표시 문장', () => {
    expect(
      text(formHero({ name: '', amount: null, verb: '모을까요?', what: '무엇', money })),
    ).toEqual(['무엇을 매달 얼마씩', '모을까요?']);
  });
  it('이름만 고르면 금액 자리는 자리표시', () => {
    expect(
      text(formHero({ name: '여행', amount: null, verb: '모을까요?', what: '무엇', money })),
    ).toEqual(['여행에', '매달 얼마씩 모을까요?']);
  });
  it('이름과 금액이면 금액 조각만 accent', () => {
    const h = formHero({ name: ' 여행 ', amount: 300_000, verb: '모을까요?', what: '무엇', money });
    expect(text(h)).toEqual(['여행에', '매달 300,000원씩 모을까요?']);
    expect(
      h
        .flat()
        .filter((p) => p.tone === 'accent')
        .map((p) => p.text),
    ).toEqual(['300,000원']);
  });
  it('금액만 고르면 이름 자리는 무엇', () => {
    expect(text(formHero({ name: '', amount: 0, verb: '쓸까요?', what: '무엇', money }))).toEqual([
      '무엇에',
      '매달 0원씩 쓸까요?',
    ]);
  });
});

// 2026-12-02 사용자 결정으로 ‘자동으로 나가요’(auto_pay)를 없앰: 선택지는 확인 / 확인 안 해요 둘
describe('어떻게 챙겨요?', () => {
  it('확인 목록에 넣으면 check, 아니면 off', () => {
    expect(lineMode({ inChecklist: true })).toBe('check');
    expect(lineMode({ inChecklist: false })).toBe('off');
  });
  it('구간 값 → 줄 설정', () => {
    expect(modeSettings('check')).toEqual({ inChecklist: true });
    expect(modeSettings('off')).toEqual({ inChecklist: false });
  });
});

describe('저축·투자 추가 필수', () => {
  it('이름과 1만 원 단위 금액이 있어야 함', () => {
    expect(savingFormReady('', 100_000)).toBe(false);
    expect(savingFormReady('여행', null)).toBe(false);
    expect(savingFormReady('여행', 15_000)).toBe(false);
    expect(savingFormReady('여행', 0)).toBe(true);
    expect(savingFormReady('여행', 300_000)).toBe(true);
  });
});
