// End-to-end tests: a real browser against a real backend with a throwaway database.
// Run with `npm run test:e2e`. Uses ports 8100 (API) and 5180 (app) so it doesn't
// clash with a dev server already running on 8000/5173.
import { defineConfig, devices } from '@playwright/test';

const python = process.env.E2E_PYTHON || 'python';
const backendEnv = {
  DATABASE_URL: 'sqlite:///e2e.sqlite3',
  DEBUG: 'True',
  GEMINI_API_KEY: '',
  EMAIL_HOST_USER: '',
  BREVO_API_KEY: '',
  AWS_STORAGE_BUCKET_NAME: '',
  SENTRY_DSN: '',
};

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5180',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: `rm -f e2e.sqlite3 && ${python} manage.py migrate --no-input -v0 && ${python} manage.py load_level_content -v0 && ${python} manage.py runserver 8100 --noreload`,
      cwd: '../backend',
      env: backendEnv,
      url: 'http://localhost:8100/api/v1/health/',
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --port 5180 --strictPort',
      env: { API_PROXY_TARGET: 'http://localhost:8100' },
      url: 'http://localhost:5180',
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
