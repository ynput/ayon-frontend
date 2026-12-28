import { expect, test, type Page } from '@playwright/test'
import path from 'path'
import { build } from 'vite'
import { ayonFederation } from '../../addon-dev/src/federation'

// The build of an addon as AYON loads it (addon-dev/src/federation.ts), of a small addon that uses
// AYON's component library, React and styled-components.
const root = path.join(__dirname, 'fixtures/federation-addon')

const buildAddon = async (
  options: Partial<Parameters<typeof ayonFederation>[0]> = {
    exposes: { './manifest': './src/manifest.ts' },
  },
) => {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'error',
    plugins: await ayonFederation({
      name: 'federation_addon',
      exposes: {},
      root,
      ...options,
    }),
    build: { write: false, minify: false, target: 'esnext' },
  })
  return [result].flat().flatMap((bundle) => ('output' in bundle ? bundle.output : []))
}

test('an addon is built without a copy of the packages AYON provides', async () => {
  const output = await buildAddon()
  const packages = new Set(
    output
      .flatMap((file) => (file.type === 'chunk' ? file.moduleIds : []))
      .map((id) => id.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1]),
  )

  // these two have to be there: AYON doesn't provide styled-components, which needs React at once
  expect([...packages]).toEqual(expect.arrayContaining(['react', 'styled-components']))
  expect([...packages]).not.toContain('@ynput/ayon-react-components')
  expect([...packages]).not.toContain('react-dom')
  // AYON only loads the remote entry: no page of its own
  expect(output.map((file) => file.fileName)).toContain('remoteEntry.js')
  expect(output.filter((file) => file.fileName.endsWith('.html'))).toEqual([])
})

// Two addons that start together both ask AYON for its packages. While one loads a package, the other
// finds no provider for it, and has to ask again instead of starting without the package.
test('an addon waits for a package another addon is loading', async () => {
  const output = await buildAddon()
  const code = output.map((file) => (file.type === 'chunk' ? file.code : '')).join('\n')
  const source = code.match(
    /const __mfResolveImportFalseShared = async \(pkg, share\) => \{[\s\S]*?\n\s*\};/,
  )?.[0]
  expect(source, 'the function that asks AYON for a package').toBeTruthy()

  // asks for react-dom, which AYON's list has as `provider`; `pending` tells whether it is still missing
  const ask = async (provider: { import?: false }, pending: (asked: number) => boolean) => {
    let asked = 0
    const resolve = new Function(
      'shared',
      '__mfResolveImportFalseSharedOnce',
      '__mfIsRuntimeOnlySharePending',
      `${source}; return __mfResolveImportFalseShared`,
    )(
      { 'react-dom': { '18.3.1': { shareConfig: provider } } },
      async () => void asked++,
      () => pending(asked),
    )
    await resolve('react-dom', {})
    return asked
  }

  // the other addon is done at the third try
  expect(await ask({}, (asked) => asked < 3)).toBe(3)
  // nobody has the package: no point in asking again
  expect(await ask({ import: false }, () => true)).toBe(1)
})

// A package added with `shared`: the addon's copy, unless AYON has one.
test.describe('a package AYON may not have', () => {
  const build = () =>
    buildAddon({ exposes: { './late': './src/late.ts' }, shared: ['react-markdown'] })

  /** Loads the addon in a page as AYON does (`isProvided`: one with the package) and opens its page. */
  const openPage = async (
    page: Page,
    output: Awaited<ReturnType<typeof build>>,
    isProvided = false,
  ) => {
    const loaded: string[] = []
    await page.route('http://addon.test/**', (route) => {
      const name = new URL(route.request().url()).pathname.slice(1)
      const file = output.find((file) => file.fileName === name)
      if (!file) return route.fulfill({ contentType: 'text/html', body: '<html></html>' })
      loaded.push(name)
      const body = file.type === 'chunk' ? file.code : file.source.toString()
      return route.fulfill({ contentType: 'text/javascript', body })
    })
    await page.goto('http://addon.test/')
    await page.evaluate(async (isProvided) => {
      const provided = {
        version: '10.1.0',
        from: 'host',
        scope: ['default'],
        shareConfig: { singleton: true, requiredVersion: false },
        loaded: true,
        lib: () => function AyonsMarkdown() {},
      }
      const shared = isProvided ? { 'react-markdown': { '10.1.0': provided } } : {}
      Object.assign(window, {
        __FEDERATION__: { __INSTANCES__: [{ name: 'host', options: { shared } }] },
      })
      const remote = await import('http://addon.test/remoteEntry.js' as string)
      await remote.init(shared)
      Object.assign(window, { addonModule: (await remote.get('./late'))() })
    }, isProvided)
    const atStart = [...loaded]
    const component = await page.evaluate(
      async () => (await (window as any).addonModule.openPage()).component,
    )
    return { atStart, afterwards: loaded.slice(atStart.length), component }
  }

  const copiesIn = (output: Awaited<ReturnType<typeof build>>) =>
    output.flatMap((file) =>
      file.type === 'chunk' &&
      file.moduleIds.some((id) => /node_modules\/react-markdown\//.test(id))
        ? [file.fileName]
        : [],
    )

  // The package imports React, which is shared too: the copy must not wait for itself.
  test("the addon's copy loads with the page that needs it, before it", async ({ page }) => {
    const output = await build()
    const [copy, ...others] = copiesIn(output)
    expect(copy).toBeTruthy()
    expect(others).toEqual([])

    const { atStart, afterwards, component } = await openPage(page, output)
    expect(atStart).not.toContain(copy)
    expect(afterwards).toContain(copy)
    expect(component).toBe('Markdown')
  })

  test("AYON's package is used when it has one", async ({ page }) => {
    const output = await build()
    const { atStart, afterwards, component } = await openPage(page, output, true)
    expect(component).toBe('AyonsMarkdown')
    expect([...atStart, ...afterwards]).not.toContain(copiesIn(output)[0])
  })
})
