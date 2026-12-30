// ayonAddon(): the Vite setup of an AYON addon frontend in one plugin.
//   build: module federation (remote `name`, ./manifest exposed, the packages AYON provides
//          taken from AYON and not bundled), output in dist/modules/<name>
//   `ayon-addon dev --ayon`: the same build, watched, plus /ayon-addon.json for AYON's dev override
//   `ayon-addon dev`: the Vite dev server with the dev shell (standalone.ts)
import { writeFileSync } from 'fs'
import path from 'path'
import type { Plugin, PluginOption, UserConfig } from 'vite'
import { ayonFederation } from './federation.js'
import type { AyonFederationOptions } from './federation.js'
import { DEDUPE } from './packages.js'
import { readAddonProject } from './project.js'
import type { RestOptions } from './rest.js'
import { standalonePlugin } from './standalone.js'

export type { RestOptions } from './rest.js'

export interface AyonAddonOptions {
  /** the federation remote name: the key in the server's `frontend_modules` */
  name: string
  /** the manifest module, exposed as ./manifest (default ./src/manifest.ts) */
  manifest?: string
  /** more modules to expose, e.g. keyword modules kept for AYON versions without slots */
  exposes?: Record<string, string>
  /** more packages to share with AYON as singletons, see `ayonFederation()` */
  shared?: AyonFederationOptions['shared']
  /** where `ayon-addon preview` reads fixtures (default dev/fixtures) */
  fixtures?: string
  /** `ayon-addon generate-rest`: where the endpoints of the addon's server go */
  rest?: RestOptions
}

/** What `ayon-addon dev --ayon` serves next to the build, read by AYON's dev override. */
export interface AddonDevInfo {
  name: string
  version: string
  remote: string
  modules: string[]
  buildId: string
}

export { ayonFederation } from './federation.js'
export type { AyonFederationOptions } from './federation.js'
export { ADDON_API, DEDUPE, HOST_PACKAGES, SHARED_PACKAGE } from './packages.js'

/** The Vite plugins of an AYON addon frontend. Use with @vitejs/plugin-react. */
export const ayonAddon = async (options: AyonAddonOptions): Promise<PluginOption[]> => {
  const root = process.cwd()
  const project = readAddonProject(root)
  const manifest = options.manifest || './src/manifest.ts'
  const exposes = { './manifest': manifest, ...options.exposes }
  const outDir = path.join('dist', 'modules', options.name)

  const federationPlugins = await ayonFederation({
    name: options.name,
    exposes,
    root,
    shared: options.shared,
  })

  const config: Plugin = {
    name: 'ayon-addon',
    // the CLI reads the options from the addon's vite.config.ts (generate-rest)
    api: { options },
    config(_config, { command, mode }): UserConfig {
      return {
        base: '',
        resolve: { dedupe: DEDUPE },
        build:
          command === 'build'
            ? {
                target: 'chrome89',
                outDir,
                emptyOutDir: true,
                cssCodeSplit: false,
                minify: mode !== 'development',
                sourcemap: mode === 'development',
              }
            : undefined,
      }
    },
  }

  // `ayon-addon dev --ayon` sets AYON_ADDON_DEV: after each rebuild, tell AYON's dev override about it
  const devInfo: Plugin = {
    name: 'ayon-addon:dev-info',
    apply: 'build',
    writeBundle(outputOptions) {
      if (process.env.AYON_ADDON_DEV !== '1' || !outputOptions.dir) return
      const info: AddonDevInfo = {
        name: project.name,
        version: project.version,
        remote: options.name,
        modules: Object.keys(exposes).map((key) => key.replace(/^\.\//, '')),
        buildId: Date.now().toString(36),
      }
      writeFileSync(path.join(outputOptions.dir, 'ayon-addon.json'), JSON.stringify(info, null, 2))
    },
  }

  const standalone = standalonePlugin({
    root,
    project,
    remote: options.name,
    manifest,
    fixtures: options.fixtures || 'dev/fixtures',
  })

  return [...federationPlugins, config, devInfo, standalone]
}

export default ayonAddon
