import { describe, expect, it } from 'vitest';
import { copy } from './copy';

// 2026-12-31 승인 시안: S-14 알림 종류 이름·보조 문구, S-22 위젯 금액 도움말·자동 선택
describe('S-14 알림 종류 문구', () => {
  it('이름: 저축·투자 소식, 월간 요약', () => {
    expect(copy.kinds.progress_news).toBe('저축·투자 소식');
    expect(copy.kinds.month_us).toBe('월간 요약');
  });
  it('수입일이 있으면 새 문구, 없으면 매달 1일 그대로', () => {
    expect(copy.kindsHelp.progress_news(false)).toBe(
      '확인할 항목이 없는 달에는 수입일에 알려 드려요.',
    );
    expect(copy.kindsHelp.month_us(false)).toBe(
      '수입일 다음 날, 수입 체크와 다가올 일정을 알려 드려요.',
    );
    expect(copy.kindsHelp.progress_news(true)).toBe('매달 1일, 저축·투자 소식을 알려 드려요');
    expect(copy.kindsHelp.month_us(true)).toBe(
      '매달 1일, 이번 달 수입 체크와 다가올 일정을 알려 드려요',
    );
  });
  it('휴대폰 알림 거부 안내 한 문장', () => {
    expect(copy.pushDenied).toBe('휴대폰 설정에서 알림을 켜 주세요.');
  });
});

describe('S-22 위젯 문구', () => {
  it('앱 금액 가리기가 먼저, 아니면 스위치 켬·끔', () => {
    expect(copy.widgetAmountsHelp(true, true)).toBe('앱에서 금액을 가려 위젯에도 표시되지 않아요.');
    expect(copy.widgetAmountsHelp(true, false)).toBe(
      '앱에서 금액을 가려 위젯에도 표시되지 않아요.',
    );
    expect(copy.widgetAmountsHelp(false, true)).toBe('이 기기의 위젯에 금액이 표시돼요.');
    expect(copy.widgetAmountsHelp(false, false)).toBe('이 기기의 위젯에는 금액을 숨겨요.');
  });
  it('기본 고르기는 자동 선택(매달 금액이 큰 항목)', () => {
    expect(copy.widgetGoalDefault).toBe('자동 선택');
    expect(copy.widgetGoalDefaultSub).toBe('매달 넣는 금액이 가장 큰 항목이에요.');
  });
});
