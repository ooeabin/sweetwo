import { defineConfig } from 'vitest/config';

// 단위 테스트는 src만(e2e/는 Playwright가 돈다)
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
