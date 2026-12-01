import { defineConfig, devices } from '@playwright/test';

// 같은 기계에서 두 번 돌릴 때 E2E_PORT로 포트를 바꾼다
const port = process.env.E2E_PORT ?? '5175';

// 웹 e2e. 넓은 창과 좁은 창(768px 미만), 라이트와 다크를 같이 돈다.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
    {
      // 좁은 창 = 휴대폰. 2026-12-01부터 터치로 띄움(hasTouch: pointer coarse + hover none):
      // 앱 숫자 키패드가 창 너비가 아니라 가리키는 방식으로 갈리고(useTouch),
      // 터치 전용 CSS(칩·탭 누르는 칸 44px `(max-width: 767px) and (pointer: coarse)`)도 이제 검증됨
      name: 'narrow',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 375, height: 800 },
        hasTouch: true,
      },
    },
  ],
  // Supabase는 가짜 주소(.env.e2e)로 띄우고 테스트가 응답을 흉내 낸다(e2e/mocks/)
  webServer: {
    command: `pnpm exec vite --mode e2e --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
});
