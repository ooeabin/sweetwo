import { describe, expect, it } from 'vitest';
import { joinLineNote } from './plan-line-note';

describe('줄 보조 줄 잇기', () => {
  it('자동 정보를 맨 앞에 둠: “25일 자동, 메모”, 없으면 나머지만, 둘 다 없으면 undefined', () => {
    expect(joinLineNote('앞', ['메모'])).toBe('앞, 메모');
    expect(joinLineNote('앞', [undefined])).toBe('앞');
    expect(joinLineNote(undefined, ['메모'])).toBe('메모');
    expect(joinLineNote(undefined, [undefined])).toBeUndefined();
  });
});
