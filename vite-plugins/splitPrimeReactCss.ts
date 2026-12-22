import { readFileSync } from 'fs'
import { createRequire } from 'module'
import type { Plugin } from 'vite'

// primereact.min.css styles every primereact component (and the Quill editor). The app and the
// addons we know of use a few; their rules (and the generic ones) are `virtual:primereact-core.css`,
// imported where the full file was, so the cascade order stays the same. The rest is
// `virtual:primereact-rest.css`, loaded after start up for addons that use other components.
// A rule is core when every `.p-<group>-…` class in its selector belongs to a group listed here.
const CORE_GROUPS = [
  // generic
  'component',
  'hidden',
  'disabled',
  'link',
  'fluid',
  'icon',
  'iconbase',
  'overlay',
  'connected',
  'ripple',
  'ink',
  'input',
  'inputtext',
  'inputwrapper',
  'invalid',
  'error',
  'unselectable',
  'sr',
  'highlight',
  'focus',
  'filled',
  'float',
  'label',
  'placeholder',
  'state',
  'clearfix',
  'text',
  'flex',
  'grid',
  'items',
  'item',
  'toggleable',
  'overflow',
  'align',
  // used by the app: tables, context menu, dialogs, splitter (ours keeps its class names)
  'datatable',
  'treetable',
  'column',
  'row',
  'rowgroup',
  'sortable',
  'resizable',
  'reorderable',
  'frozen',
  'scrollable',
  'selectable',
  'checkbox',
  'radiobutton',
  'paginator',
  'dropdown',
  'inputnumber',
  'multiselect',
  'virtualscroller',
  'dialog',
  'confirm',
  'selectbutton',
  'buttonset',
  'button',
  'contextmenu',
  'menu',
  'menuitem',
  'submenu',
  'separator',
  'splitter',
  'tooltip',
  'overlaypanel',
  'popover',
  'tree',
  'treenode',
  'scrollpanel',
  'listbox',
  'chips',
  'badge',
  'skeleton',
  // used by addons through the host's css: progress bars and spinners, password inputs
  'progressbar',
  'progressspinner',
  'progress',
  'password',
]

const require = createRequire(import.meta.url)

// rules and at-rules (with their nested rules) of a minified stylesheet
const blocks = (css: string) => {
  const result: string[] = []
  let start = 0
  while (start < css.length) {
    let depth = 0
    let end = start
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++
      else if (css[end] === '}' && --depth === 0) {
        end++
        break
      }
    }
    result.push(css.slice(start, end))
    start = end
  }
  return result
}

const split = () => {
  const css = readFileSync(require.resolve('primereact/resources/primereact.min.css'), 'utf8')
  const core: string[] = []
  const rest: string[] = []
  for (const block of blocks(css)) {
    const selector = block.startsWith('@') ? block : block.slice(0, block.indexOf('{'))
    const groups = [...selector.matchAll(/\.p-([a-z]+)/g)].map((match) => match[1])
    const isQuill = block.trimStart().startsWith('/*') || block.includes('.ql-')
    if (!isQuill && groups.every((group) => CORE_GROUPS.includes(group))) core.push(block)
    else rest.push(block)
  }
  return { core: core.join(''), rest: rest.join('') }
}

const IDS = {
  'virtual:primereact-core.css': 'core',
  'virtual:primereact-rest.css': 'rest',
} as const

export const splitPrimeReactCss = (): Plugin => {
  let parts: ReturnType<typeof split> | undefined
  return {
    name: 'ayon:split-primereact-css',
    resolveId: (id) => (id in IDS ? '\0' + id : null),
    load(id) {
      const part = IDS[id.slice(1) as keyof typeof IDS]
      if (!id.startsWith('\0') || !part) return null
      parts ??= split()
      return parts[part]
    },
  }
}
