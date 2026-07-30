import { defineConfig, devices } from '@playwright/test';
import { config } from './utils/env-config';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false, // Salesforce orgs can rate-limit/behave inconsistently under heavy parallelism
  retries: process.env.CI ? 2 : 0, // Lightning has occasional transient slowness — retry in CI
  workers: process.env.CI ? 2 : undefined,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
    ...(process.env.CI ? [['github'] as const] : []),
  ],

  use: {
    baseURL: config.baseURL,
    trace: 'retain-on-failure',
    video: 'on',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000, // Lightning components can be slow to become interactive
    navigationTimeout: 30_000,
    launchOptions: {
      args: ['--disable-features=OptimizationGuide', '--disable-background-networking'],
    },
  },

  projects: [
    // Runs first: logs in once per environment and saves the session
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: config.storageStatePath,
      },
      dependencies: ['setup'],
    },
    // Add additional browser projects as needed, e.g.:
    // {
    //   name: 'firefox',
    //   use: { ...devices['Desktop Firefox'], storageState: config.storageStatePath },
    //   dependencies: ['setup'],
    // },
  ],
});
