import path from 'path'
import type { Plugin } from 'vite'

export interface ImportRedirect {
  /** the import specifier, e.g. 'overlayscrollbars-react' */
  source: string
  /** only imports from modules whose id matches */
  importer: RegExp
  /** the module to use instead, relative to the project root */
  to: string
}

/**
 * Production build only: resolves some imports of a dependency to a module of ours instead, e.g.
 * a lazy wrapper around a library another package imports statically. The replacement's own
 * import of the original resolves normally.
 */
export const redirectImports = (redirects: ImportRedirect[]): Plugin => ({
  name: 'ayon:redirect-imports',
  apply: 'build',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!importer) return null
    const redirect = redirects.find((r) => r.source === source && r.importer.test(importer))
    if (!redirect) return null
    return this.resolve(path.resolve(redirect.to), importer, { ...options, skipSelf: true })
  },
})
