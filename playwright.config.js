// @ts-check
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e', testMatch: '*.spec.js', timeout: 240_000, expect: { timeout: 20_000 }, fullyParallel: false, workers: 1,
  retries: process.env.CI ? 1 : 0, reporter: 'list',
  use: {
    baseURL: 'http://localhost:4187', viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: { command: 'npx --yes http-server -p 4187 -c-1 -s .', url: 'http://localhost:4187', reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
