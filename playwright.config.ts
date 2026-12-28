import { ayonConfig } from '@ynput/ayon-e2e/config'
import path from 'path'

// `--project=unit` alone: these tests need no server, so the app isn't built for them
const onlyUnitTests =
  process.argv.includes('--project=unit') &&
  process.argv.filter((arg) => arg.startsWith('--project')).length === 1

const AUTH_FILE = path.join(__dirname, 'playwright/.auth/admin.json')

// The shared settings, the frontend server and the setup/chromium projects come from
// @ynput/ayon-e2e (e2e/AGENTS.md). .env.test.local holds the test credentials.
const config = ayonConfig(
  {},
  {
    globalTeardown: './tests/e2e/global.teardown.ts',
    projects: [
      // pure logic tests, no browser or server needed
      { name: 'unit', testDir: './tests/unit' },
      // the chromium tests start signed in as the admin (auth.setup.ts)
      { name: 'chromium', use: { storageState: AUTH_FILE } },
    ],
  },
)

export default onlyUnitTests
  ? { ...config, webServer: undefined, globalTeardown: undefined }
  : config
