import { defineConfig } from '@playwright/test';
// Una sola instancia a la vez: las pruebas comparten la GPU y medirían su propia competencia.
export default defineConfig({
  testDir: 'tests', testMatch: /.*\.spec\.ts/, workers: 1, fullyParallel: false, timeout: 90_000, retries: 0, reporter: [['list'], ['json', { outputFile: 'reports/tests/playwright.json' }]], outputDir: 'test-results',
  use: { baseURL: 'http://127.0.0.1:5274', channel: 'chrome', headless: true, viewport: { width: 1600, height: 900 }, screenshot: 'only-on-failure', launchOptions: { args: ['--force_high_performance_gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] } },
  webServer: { command: 'npx vite preview', url: 'http://127.0.0.1:5274', reuseExistingServer: true, timeout: 30_000 },
});
