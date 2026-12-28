import type { Plugin } from 'vite'

/**
 * Prism's language files use the global `Prism` without importing it. Rolldown runs a CommonJS
 * module only when an importer asks for it, so in a chunk of their own the languages ran before
 * Prism: "Prism is not defined". This adds the import.
 */
export const prismLanguages = (): Plugin => ({
  name: 'ayon:prism-languages',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/prismjs\/components\/prism-[\w-]+\.js$/.test(id)) return null
    return { code: `import 'prismjs';${code}`, map: null }
  },
})
