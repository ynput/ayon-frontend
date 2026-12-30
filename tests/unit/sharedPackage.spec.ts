import { expect, test } from '@playwright/test'
import { execFileSync } from 'child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import path from 'path'
import { build, type Rollup } from 'vite'

// What an addon or another app downloads when it imports one thing of the published
// @ynput/ayon-frontend-shared: that thing, not everything else in the package.

const ROOT = path.resolve(__dirname, '../..')
const DIR = path.join(ROOT, 'node_modules/.cache/shared-package')
const PACKAGE = path.join(DIR, 'node_modules/@ynput/ayon-frontend-shared')

// one after the other in one worker: they share the built package and the entry file
test.describe.configure({ mode: 'default' })

test.beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true })
  mkdirSync(PACKAGE, { recursive: true })
  execFileSync('npx', ['vite', 'build', 'shared', '--outDir', path.join(PACKAGE, 'dist')], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'production', SHARED_TYPES: '0' },
  })
  const manifest = readFileSync(path.join(ROOT, 'shared/package.json'), 'utf8')
  writeFileSync(path.join(PACKAGE, 'package.json'), manifest)
})

/** The package's own code a build has for these imports, in kB. Other packages are left out. */
const sizeOf = async (names: string, entry: string) => {
  const file = path.join(DIR, 'entry.js')
  writeFileSync(
    file,
    `import { ${names} } from '@ynput/ayon-frontend-shared/${entry}'\nconsole.log(${names})`,
  )
  const { output } = (await build({
    root: DIR,
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      rollupOptions: {
        input: file,
        external: (id) => !/^[./\0]|^@ynput\/ayon-frontend-shared/.test(id),
      },
    },
  })) as Rollup.RollupOutput
  const chunks = output.filter((file) => file.type === 'chunk')
  return chunks.reduce((sum, { code }) => sum + code.length, 0) / 1000
}

for (const [entry, names, limit] of [
  ['components', 'SimpleSearchField', 5],
  ['components', 'InfoMessage', 10],
  ['components', 'EmptyPlaceholder', 30],
  ['util', 'matchSearchQuery', 5],
  ['util', 'formatTime', 5],
  ['context', 'useMenuContext', 5],
] as const) {
  test(`${names} brings only its own code`, async () => {
    expect(await sizeOf(names, entry)).toBeLessThan(limit)
  })
}

test('an API hook keeps every endpoint', async () => {
  // they register when their files load: without them, e.g. cache tags would be missing
  const size = await sizeOf('useGetUsersQuery', 'api')
  expect(size).toBeGreaterThan(0.9 * (await sizeOf('api', 'api')))
  expect(size).toBeGreaterThan(200)
})

test('every entry has the types of its source', () => {
  const { exports } = JSON.parse(readFileSync(path.join(ROOT, 'shared/package.json'), 'utf8'))
  const config = readFileSync(path.join(ROOT, 'shared/vite.config.ts'), 'utf8')
  const sources = Object.fromEntries(
    [...config.matchAll(/(\w+): resolve\(__dirname, 'src\/([\w/]+)\.ts'\)/g)].map(
      ([, name, file]) => [name === 'index' ? '.' : `./${name}`, `./dist/types/${file}.d.ts`],
    ),
  )
  const types = Object.entries<{ types?: string }>(exports).flatMap(([name, entry]) =>
    entry.types ? [[name, entry.types]] : [],
  )
  expect(Object.fromEntries(types)).toEqual(sources)
})

test("the stylesheet has AYON's loading skeletons", () => {
  const css = readFileSync(path.join(PACKAGE, 'dist/style.css'), 'utf8')
  expect(css).toContain('@keyframes shimmer')
  expect(css).toMatch(/\.loading[^{]*\{[^}]*--shimmer-hue/)
})
