import { defineConfig, devices } from '@playwright/test';
const PORT = Number(process.env.E2E_PORT ?? 5301);
export default defineConfig({
  testDir: './e2e', timeout: 60_000, fullyParallel: true,
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: 'chrome' },
  projects: [{ name: 'narrow', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 800 }, hasTouch: true, channel: 'chrome' } }],
  webServer: { command: `pnpm exec vite --mode e2e --host 127.0.0.1 --port ${PORT} --strictPort`, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false, timeout: 120_000 },
});
