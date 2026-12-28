// ayonFederation(): the module federation setup of a build AYON loads. ayonAddon() uses it; an addon
// with a Vite config of its own (several remotes, another folder layout) uses it directly.
import { existsSync, readFileSync } from 'fs'
import path from 'path'
import type { Plugin, UserConfig } from 'vite'
import {
  ADDON_API,
  COMPONENT_LIBRARY,
  FALLBACK_PACKAGES,
  HOST_PACKAGES,
  SHARED_PACKAGE,
} from './packages.js'
import { importFromProject, installedVersion } from './project.js'

export interface AyonFederationOptions {
  /** the federation remote name: the key in the server's `frontend_modules` */
  name: string
  /** the modules AYON can load, e.g. `{ './manifest': './src/manifest.ts' }` */
  exposes: Record<string, string>
  /** the folder whose package.json and node_modules have the addon's packages (default: cwd) */
  root?: string
  /**
   * More packages to share with AYON as singletons, by name (a slash at the end: with every entry).
   * The build has its own copy, for an AYON that doesn't provide the package. With
   * `{ '<package>': { import: false } }` it has none.
   */
  shared?: string[] | Record<string, { import?: false }>
}

const FEDERATION_PLUGIN = '@module-federation/vite'

// `@scope/name/entry` or `name/` to the package's name
const packageOf = (key: string) =>
  key
    .split('/')
    .slice(0, key.startsWith('@') ? 2 : 1)
    .join('/')

type ShareOptions = { import?: false }

const extraShares = (shared: AyonFederationOptions['shared'] = []): [string, ShareOptions][] =>
  Array.isArray(shared) ? shared.map((name) => [name, {}]) : Object.entries(shared)

const buildShared = (root: string, extra: AyonFederationOptions['shared']) => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  const declared: Record<string, string> = { ...pkg.devDependencies, ...pkg.dependencies }
  const range = (name: string) => {
    const declaredRange = declared[name]
    if (declaredRange && /^[\^~><=\d]/.test(declaredRange)) return declaredRange
    const version = installedVersion(root, name)
    return version ? `^${version}` : false
  }

  const shared: Record<string, object> = {}
  const share = (key: string, options: ShareOptions) => {
    const name = packageOf(key)
    if (!installedVersion(root, name)) return
    // a copy only of what this frontend uses, not of what happens to be installed in a folder above
    const isOwn = declared[name] || existsSync(path.join(root, 'node_modules', name))
    if (options.import !== false && !isOwn) return
    shared[key] = { singleton: true, requiredVersion: range(name), ...options }
  }

  // import: false: the build has no copy, the addon only runs with AYON's. The slash shares every
  // entry of a package, but only once the addon imports one: the rest is asked for when the addon
  // starts, and AYON would load these two for nothing.
  const onceImported = [COMPONENT_LIBRARY, SHARED_PACKAGE]
  for (const name of HOST_PACKAGES) {
    if (onceImported.includes(name)) continue
    share(name, FALLBACK_PACKAGES.includes(name) ? {} : { import: false })
  }
  for (const name of onceImported) share(`${name}/`, { import: false })
  // a second copy would have its own registry
  share(ADDON_API, { import: false })
  for (const [name, options] of extraShares(extra)) share(name, options)
  return shared
}

const LOAD_COPIES = '__ayonLoadCopies'
const DYNAMIC_IMPORT = /\bimport\(\s*(["'`])([^"'`\n]+)\1\s*\)/g

/** Whether a module is the federation plugin's stand-in for one of the packages (or their entries). */
const isWrapperOf = (id: string, packages: string[]) => {
  const share = id.match(/__loadShare__(.+?)__loadShare__/)?.[1]
  // how the plugin writes a package's name in a file's
  const name = share
    ?.replace(/_mf_0_/g, '@')
    .replace(/_mf_1_/g, '/')
    .replace(/_mf_2_/g, '-')
  return !!name && packages.some((key) => packageOf(key) === packageOf(name))
}

/** The file and every file it imports, directly or not, except with import(). */
const staticImportsOf = (file: string, chunks: Record<string, { imports: string[] }>) => {
  const files = new Set([file])
  for (const name of files) chunks[name]?.imports.forEach((imported) => files.add(imported))
  return [...files].filter((name) => chunks[name])
}

/**
 * Fixes two things in the code the federation plugin generates.
 *
 * 1. While a remote loads a package from AYON, the plugin swaps AYON's entry in the list all
 *    remotes share. Another remote that asks for the same package at that moment gives up without a
 *    word, and its modules run without it ("Cannot read properties of undefined"). Here it waits
 *    and asks again.
 * 2. A remote loads every package it has a copy of when it starts, so on every page. Here a copy
 *    loads when the addon first imports a file that needs it, before that file runs. Unless AYON
 *    provides the package: then AYON's copy has to be there first.
 */
const patchFederation = (lateCopies: string[]): Plugin => ({
  name: 'ayon-federation:patch',
  apply: 'build',
  // the federation plugin writes the remote entry in a transform of its own
  enforce: 'post',
  transform(code, id) {
    const unknown = (what: string) =>
      this.error(
        `ayonFederation() can't find ${what} in the code of this ${FEDERATION_PLUGIN} version: use the version in the peerDependencies of @ynput/ayon-addon-dev`,
      )

    if (id.includes('virtual:mf-REMOTE_ENTRY_ID')) {
      const start = 'const __mfResolveImportFalseShared = async (pkg, share) => {'
      if (!code.includes(start)) return unknown('the share loader')
      return {
        code: code.replace(
          start,
          `const __mfResolveImportFalseShared = async (pkg, share) => {
      for (let attempt = 0; attempt < 6000; attempt++) {
        await __mfResolveImportFalseSharedOnce(pkg, share);
        const providers = Object.values(shared?.[pkg] ?? {});
        if (!__mfIsRuntimeOnlySharePending(pkg) || !providers.some((provider) => provider.shareConfig?.import !== false)) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    const __mfResolveImportFalseSharedOnce = async (pkg, share) => {`,
        ),
        map: null,
      }
    }

    if (id.includes('virtual:mf-localSharedImportMap')) {
      let result = code
      for (const name of lateCopies) {
        // every entry of the package that the addon imports, if it does
        if (!result.includes(`name: "${packageOf(name)}`)) continue
        const entries = new RegExp(
          `(name: "${packageOf(name)}(?:/[^"]*)?",(?:(?!name: ")[\\s\\S])*?materialize: )true`,
          'g',
        )
        if (!entries.test(result)) return unknown(name)
        result = result.replace(
          entries,
          `$1!!globalThis.__FEDERATION__?.__INSTANCES__?.some((instance) => instance.name === "host" && instance.options.shared?.["${packageOf(
            name,
          )}"])`,
        )
      }
      return { code: result, map: null }
    }
  },
  // Every import() of a file that needs a late copy loads the copy first. The plugin only does that
  // for packages without one, and starts the load of a copy while the file already runs.
  renderChunk(code, chunk, _output, { chunks }) {
    const wrappersFor = (file: string) =>
      staticImportsOf(file, chunks).filter((name) =>
        chunks[name].moduleIds.some((id) => isWrapperOf(id, lateCopies)),
      )
    // whatever imported this file has loaded the copies already
    if (wrappersFor(chunk.fileName).length) return null
    const folder = path.posix.dirname(chunk.fileName)
    const toChunk = (file: string) => `import("./${path.posix.relative(folder, file)}")`
    let hasLateImports = false

    const result = code.replace(DYNAMIC_IMPORT, (expression, _quote, specifier) => {
      const file = path.posix.join(folder, specifier)
      // a copy itself can't wait for the copies
      const isCopy = chunks[file]?.moduleIds.some((id) => id.includes('__prebuild__'))
      if (isCopy || !chunk.dynamicImports.includes(file)) return expression
      const wrappers = wrappersFor(file)
      if (!wrappers.length) return expression
      hasLateImports = true
      return `${LOAD_COPIES}(() => [${wrappers.map(toChunk)}]).then(() => ${expression})`
    })
    if (!hasLateImports) return null

    return {
      code: `${result}
function ${LOAD_COPIES}(wrappers) {
  return Promise.all(wrappers()).then(() => Promise.all(globalThis.__mf_module_cache__?.pendingShareLoads ?? []));
}
`,
      map: null,
    }
  },
})

// the build's entry instead of index.html, a stand-alone page: AYON loads remoteEntry.js, nothing else
const BUILD_ENTRY = '\0ayon-federation-entry'

const remoteOnly: Plugin = {
  name: 'ayon-federation:remote-only',
  apply: 'build',
  config: (): UserConfig => ({
    base: '',
    build: { rollupOptions: { input: { 'ayon-addon': BUILD_ENTRY } } },
  }),
  resolveId: (id) => (id === BUILD_ENTRY ? id : undefined),
  load: (id) => (id === BUILD_ENTRY ? 'export {}' : undefined),
}

/** The plugins that make a build a remote AYON loads. Only for the build: a dev server has no AYON. */
export const ayonFederation = async ({
  name,
  exposes,
  root = process.cwd(),
  shared,
}: AyonFederationOptions): Promise<Plugin[]> => {
  const { federation } = await importFromProject<typeof import('@module-federation/vite')>(
    root,
    FEDERATION_PLUGIN,
  )
  const plugins = ([] as Plugin[]).concat(
    federation({
      name,
      filename: 'remoteEntry.js',
      exposes,
      remotes: {},
      // AYON loads the modules at runtime, it needs no federation type declarations
      dts: false,
      // use what AYON already loaded (its store, api and contexts), even when this addon was
      // built against a newer version
      shareStrategy: 'loaded-first',
      shared: buildShared(root, shared),
    }) as Plugin | Plugin[],
  )
  plugins.forEach((plugin) => (plugin.apply = plugin.apply || 'build'))

  const lateCopies = extraShares(shared)
    .filter(([key, options]) => options.import !== false && installedVersion(root, packageOf(key)))
    .map(([key]) => key)
  return [...plugins, patchFederation(lateCopies), remoteOnly]
}
