import { describe, expect, it } from 'vitest';
import { splitSentences } from './sentences';

describe('splitSentences', () => {
  it('마침표 뒤 공백 + 한글에서 나눔(A-07 초대 만료)', () => {
    expect(splitSentences('초대가 만료됐어요. 새 코드를 요청해 주세요')).toEqual([
      '초대가 만료됐어요.',
      '새 코드를 요청해 주세요',
    ]);
  });
  it('물음표·느낌표도', () => {
    expect(splitSentences('정말 지울까요? 되돌릴 수 없어요')).toEqual([
      '정말 지울까요?',
      '되돌릴 수 없어요',
    ]);
    expect(splitSentences('다 모았어요! 계속 모을까요?')).toEqual([
      '다 모았어요!',
      '계속 모을까요?',
    ]);
  });
  it('세 문장', () => {
    expect(splitSentences('하나예요. 둘이에요. 셋이에요')).toEqual([
      '하나예요.',
      '둘이에요.',
      '셋이에요',
    ]);
  });
  it('따옴표로 시작하는 다음 문장', () => {
    expect(splitSentences('저장했어요. “모두 계획대로 됐어요”를 눌러 주세요')).toEqual([
      '저장했어요.',
      '“모두 계획대로 됐어요”를 눌러 주세요',
    ]);
  });
  it('한 문장은 그대로', () => {
    expect(splitSentences('초대가 만료됐어요')).toEqual(['초대가 만료됐어요']);
    expect(splitSentences('로그인이 만료됐어요.')).toEqual(['로그인이 만료됐어요.']);
  });
  it('숫자·금액·주소는 나누지 않음', () => {
    expect(splitSentences('금리 3.5% 예금이에요')).toEqual(['금리 3.5% 예금이에요']);
    expect(splitSentences('1. 첫째 할 일')).toEqual(['1. 첫째 할 일']);
    expect(splitSentences('버전 1.2. 다음 버전')).toEqual(['버전 1.2. 다음 버전']);
    expect(splitSentences('sweetwo.app 에서 받아요')).toEqual(['sweetwo.app 에서 받아요']);
    expect(splitSentences('3,500,000원을 모았어요')).toEqual(['3,500,000원을 모았어요']);
  });
  it('뒤가 영문이면 나누지 않음', () => {
    expect(splitSentences('끝났어요. A안으로 할게요')).toEqual(['끝났어요. A안으로 할게요']);
    expect(splitSentences('see e.g. 3 items')).toEqual(['see e.g. 3 items']);
  });
  it('한글 문장 끝 뒤 숫자로 시작하는 문장은 나눔', () => {
    expect(splitSentences('다 모았어요. 3,000,000원 남았어요')).toEqual([
      '다 모았어요.',
      '3,000,000원 남았어요',
    ]);
  });
  it('문구에 넣은 줄바꿈도 줄을 나눔(2026-12-11, A-06 PIN·P-01 초대 제목)', () => {
    expect(splitSentences('앱을 열 때 쓸\nPIN 6자리를 정해 주세요')).toEqual([
      '앱을 열 때 쓸',
      'PIN 6자리를 정해 주세요',
    ]);
    expect(splitSentences('우리 이제 미래를 좀\n도모해 볼까 해…')).toEqual([
      '우리 이제 미래를 좀',
      '도모해 볼까 해…',
    ]);
  });
  it('초대 코드 안내(0, 1, I, O)', () => {
    expect(
      splitSentences('초대 코드에는 0, 1, I, O가 없어요. 받은 코드를 다시 확인해 주세요'),
    ).toEqual(['초대 코드에는 0, 1, I, O가 없어요.', '받은 코드를 다시 확인해 주세요']);
  });
});
