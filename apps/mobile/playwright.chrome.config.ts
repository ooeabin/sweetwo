import { defineConfig, devices } from '@playwright/test';
const port = process.env.E2E_PORT ?? '5186';
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, channel: 'chrome' },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'], channel: 'chrome', colorScheme: 'light' } },
  ],
  webServer: {
    command: `pnpm exec vite --mode e2e --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
});
