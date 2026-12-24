import path from 'path'
import { createRequire } from 'module'
import type { Plugin } from 'vite'

/**
 * The first page of a production build shows with a small icon font (src/assets/iconFont, written by
 * scripts/icon-font/build.py): the icons AYON's code names, 54 KB instead of 398 KB. This puts it in
 * the place of ARC's font and preloads it. `virtual:full-icon-font` is the url of ARC's own, which
 * src/lazy/loadIconFont.ts loads right after. The dev server uses ARC's font only.
 */

const ARC = path.dirname(
  createRequire(import.meta.url).resolve('@ynput/ayon-react-components/dist/style.css'),
)
const FULL_FONT = path.join(ARC, 'fonts/material-symbols-outlined.woff2')
const SMALL_FONT = '/src/assets/iconFont/icons.woff2'

export const iconFont = (): Plugin[] => [
  {
    // the dev server needs this too: it resolves the import, though it never runs it
    name: 'ayon:full-icon-font',
    enforce: 'pre',
    resolveId: (id) => (id === 'virtual:full-icon-font' ? `${FULL_FONT}?url&no-inline` : null),
  },
  {
    name: 'ayon:icon-font',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (
        !id.startsWith(ARC) ||
        !/\.css(\?|$)/.test(id) ||
        !code.includes(path.basename(FULL_FONT))
      )
        return null
      return { code: code.replace(`./fonts/${path.basename(FULL_FONT)}`, SMALL_FONT), map: null }
    },
    transformIndexHtml: {
      order: 'pre',
      handler: () => [
        {
          tag: 'link',
          injectTo: 'head',
          attrs: {
            rel: 'preload',
            href: SMALL_FONT,
            as: 'font',
            type: 'font/woff2',
            crossorigin: '',
          },
        },
      ],
    },
  },
]
