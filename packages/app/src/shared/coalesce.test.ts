import { expect, it, vi } from 'vitest';
import { coalesce } from './coalesce';

it('짧은 사이 여러 번 불러도 끝나고 한 번만 실행한다', () => {
  vi.useFakeTimers();
  const fn = vi.fn();
  const run = coalesce(fn, 250);
  run();
  run();
  vi.advanceTimersByTime(200);
  run();
  expect(fn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(250);
  expect(fn).toHaveBeenCalledTimes(1);
  run();
  vi.advanceTimersByTime(250);
  expect(fn).toHaveBeenCalledTimes(2);
  vi.useRealTimers();
});
