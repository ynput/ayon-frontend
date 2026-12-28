import { expect, test } from '@playwright/test'
import { readFileSync } from 'fs'
import path from 'path'

const read = (file: string) => readFileSync(path.join(__dirname, '../..', file), 'utf8')

// An entry the host doesn't provide falls back to the addon's own copy, which brings its own
// api and contexts with it, so every published entry has to be provided.
test('the host provides every published @ynput/ayon-frontend-shared entry', () => {
  const libEntries = [
    ...read('shared/vite.config.ts').matchAll(/(\w+): resolve\(__dirname, 'src\/([\w/]+)\.ts'\)/g),
  ].map(([, name, file]) => [name, file])

  // straight from @shared, or through src/remote/shared/ with its heavy components replaced
  const hostEntries = [
    ...read('src/remote/hostSharedEntries.ts').matchAll(
      /import \* as (\w+) from '(@shared|\.\/shared)\/([\w/]+)'/g,
    ),
  ].map(([, name, source, file]) => [
    name,
    source === '@shared'
      ? file
      : read(`src/remote/shared/${file}.ts`).match(/export \* from '@shared\/([\w/]+)'/)?.[1],
  ])

  // the markdown editor's parts load on their own (loadEntry in hostSharedModules.ts)
  const [, ownEntry, ownFile] =
    read('src/remote/hostSharedModules.ts').match(
      /entry === '(\w+)'\s*\? import\('@shared\/([\w/]+)'\)/,
    ) ?? []
  hostEntries.push([ownEntry, ownFile])

  const listBlock = read('src/remote/hostSharedModules.ts').match(/ENTRY_NAMES = \[([^\]]*)\]/)
  const registeredNames = [...(listBlock?.[1] ?? '').matchAll(/'(\w+)'/g)].map(([, name]) => name)

  expect(libEntries.length).toBeGreaterThan(0)
  expect(hostEntries).toEqual(libEntries)
  expect(registeredNames).toEqual(libEntries.map(([name]) => name))
})

// The same for @ynput/ayon-player: Review's player plugins read the player's contexts, so an entry
// left out gives them their own copy of it, outside the viewer's <Player>.
test('the host provides every @ynput/ayon-player entry', () => {
  const { exports } = JSON.parse(read('node_modules/@ynput/ayon-player/package.json'))
  const published = Object.keys(exports)
    .filter((key) => key !== './styles')
    .map((key) => key.replace(/^\./, ''))
    .sort()

  const listBlock = read('src/remote/hostSharedModules.ts').match(/PLAYER_ENTRIES = \[([^\]]*)\]/)
  const registered = [...(listBlock?.[1] ?? '').matchAll(/'([\w/]*)'/g)].map(([, entry]) => entry)
  const imported = [
    ...read('src/remote/hostPlayerEntries.ts').matchAll(/from '@ynput\/ayon-player([\w/]*)'/g),
  ].map(([, entry]) => entry)

  expect(registered.sort()).toEqual(published)
  expect(imported.sort()).toEqual(published)
})

// Addons that share react-router render their routes in the host's router, e.g. Reports pages
// under /projects/<project>/reports/*: it checks for a router above it and falls back to a
// MemoryRouter, takes its base path from the splat params and navigates with the host's history.
// An export left out of hostRouterExports.ts is undefined in those addons and breaks their pages.
test('the host shares the react-router API addons render their routes with', async () => {
  const { routerExports } = await import('../../src/remote/hostRouterExports')
  const used = [
    'MemoryRouter',
    'Routes',
    'Route',
    'useInRouterContext',
    'useLocation',
    'useNavigate',
    'useParams',
    'useSearchParams',
  ]
  const missing = used.filter((name) => !(routerExports as Record<string, unknown>)[name])
  expect(missing).toEqual([])
})

// Libraries read the data router contexts with useContext and expect null under a declarative
// router (use-query-params' react-router-6 adapter). Left out, they are undefined in an addon that
// shares the router, and useContext(undefined) crashes the page.
test('the host shares the data router contexts libraries read', async () => {
  const { routerExports } = await import('../../src/remote/hostRouterExports')
  const exports = routerExports as Record<string, unknown>
  expect(exports.UNSAFE_DataRouterContext).toBeDefined()
  expect(exports.UNSAFE_DataRouterStateContext).toBeDefined()
})

test('both router shares provide the host context on the first synchronous lookup', async () => {
  const { createInstance } = await import('@module-federation/enhanced/runtime')
  const { routerExports, routerShares } = await import('../../src/remote/hostRouterExports')
  const host = createInstance({ name: 'router-test', remotes: [], shared: routerShares })
  for (const name of ['react-router', 'react-router-dom']) {
    const factory = host.loadShareSync<typeof routerExports>(name)
    expect(factory().UNSAFE_NavigationContext).toBe(routerExports.UNSAFE_NavigationContext)
  }
})
