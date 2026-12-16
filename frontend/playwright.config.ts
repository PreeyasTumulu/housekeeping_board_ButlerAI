import { defineConfig, devices } from '@playwright/test'

// Own ports and own SQLite file, so the test never touches the dev servers or dev data.
// Set BASE_URL to run the same test against a deployed site instead (it resets that demo).
const API = 'http://127.0.0.1:8001'
const WEB = 'http://127.0.0.1:5174'
const BASE_URL = process.env.BASE_URL

export default defineConfig({
  testDir: 'e2e',
  workers: 1, // all tests share one database and reset it
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: BASE_URL ?? WEB, ...devices['iPhone 13'], browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: BASE_URL ? undefined : [
    {
      command: 'uv run uvicorn app.main:app --port 8001',
      cwd: '../backend',
      env: { DATABASE_URL: 'sqlite:///./e2e.db', OPENROUTER_API_KEY: '' },
      url: `${API}/api/health`,
      reuseExistingServer: false,
    },
    {
      command: 'npm run build && npx vite preview --host 127.0.0.1 --port 5174 --strictPort',
      env: { API_URL: API },
      url: WEB,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
})
