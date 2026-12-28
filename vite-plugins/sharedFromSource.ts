import { existsSync } from 'fs'
import path from 'path'
import type { Plugin } from 'vite'

const SHARED = '@ynput/ayon-frontend-shared/'

/**
 * For the dev server's dependency bundles (`optimizeDeps`). A dependency that imports
 * '@ynput/ayon-frontend-shared/api' (the player) would get its own copy of our shared source, with
 * its own store and contexts. This leaves those imports out of the bundle, as the url our own
 * modules load the same file from. `entries` maps the package's subpaths to folders of the project.
 */
export const sharedFromSource = (entries: Record<string, string>): Plugin => ({
  name: 'ayon:shared-from-source',
  resolveId(source) {
    if (!source.startsWith(SHARED)) return null
    const dir = entries[source.slice(SHARED.length)]
    const file =
      dir &&
      ['index.ts', 'index.tsx'].map((name) => path.join(dir, name)).find((name) => existsSync(name))
    if (!file) return null
    return {
      id: `/${path.relative(process.cwd(), file).split(path.sep).join('/')}`,
      external: 'absolute',
    }
  },
})
