import path from 'path'
import type { Plugin } from 'vite'

/**
 * The app imports named functions from 'lodash', which is CommonJS and can't be tree shaken,
 * so all of lodash (~560 KB minified) ended up in the main bundle. This resolves those imports
 * to lodash-es (same version) for our own source, and `lodash/get` for the packages in `packages`
 * too, so the app has one copy. Other dependencies keep lodash: a CommonJS one can't `require` it.
 */
export const lodashEs = (sourceDirs: string[], packages: RegExp[] = []): Plugin => {
  const dirs = sourceDirs.map((dir) => path.resolve(dir) + path.sep)
  return {
    name: 'ayon:lodash-es',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!/^lodash(\/|$)/.test(source) || !importer) return null
      const isOurs = dirs.some((dir) => importer.startsWith(dir))
      if (!isOurs && !packages.some((importers) => importers.test(importer))) return null
      const target = source.replace('lodash', 'lodash-es')
      return this.resolve(target, importer, { ...options, skipSelf: true })
    },
  }
}
