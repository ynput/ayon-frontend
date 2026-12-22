import { readFileSync } from 'fs'
import { createRequire } from 'module'
import path from 'path'
import type { Plugin } from 'vite'

// primereact.min.css styles every primereact component (and the Quill editor), and ARC's style.css
// carries a theme for every primereact component (and for fullcalendar). The app and the addons we
// know of use a few. Each file is split in two:
// - core (`virtual:primereact-core.css`, `virtual:arc-core.css`): the rules of those components,
//   the generic ones and everything that is not primereact (ARC's own styles, theme variables,
//   fonts). Imported where the full file was, so the cascade order stays the same.
// - rest (`virtual:primereact-rest.css`, `virtual:arc-rest.css`): loaded after start up, for
//   addons that use other components.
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
  // .p-scrollbar-measure: tables measure the scrollbar width once, when the first one mounts
  'scrollbar',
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
  // ARC's css groups some sidebar rules with the dialog's (border, padding)
  'sidebar',
  'tooltip',
  'overlaypanel',
  'popover',
  'tree',
  'treenode',
  'indeterminate',
  'scrollpanel',
  'listbox',
  'chips',
  'badge',
  'skeleton',
  'chart',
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

// rules for the Quill editor (primereact) and fullcalendar (ARC): the app uses neither
const isOther = (block: string) =>
  block.trimStart().startsWith('/*') || block.includes('.ql-') || /\.fc[-. ,:{[]/.test(block)

const split = (file: string) => {
  const css = readFileSync(file, 'utf8')
  const core: string[] = []
  const rest: string[] = []
  for (const block of blocks(css)) {
    const selector = block.startsWith('@') ? block : block.slice(0, block.indexOf('{'))
    const groups = [...selector.matchAll(/\.p-([a-z]+)/g)].map((match) => match[1])
    if (!isOther(block) && groups.every((group) => CORE_GROUPS.includes(group))) core.push(block)
    else rest.push(block)
  }
  return { core: core.join(''), rest: rest.join('') }
}

const FILES = {
  primereact: require.resolve('primereact/resources/primereact.min.css'),
  arc: require.resolve('@ynput/ayon-react-components/dist/style.css'),
}

// served as files next to the original, so its relative urls (ARC's fonts) still resolve
const IDS = Object.fromEntries(
  Object.entries(FILES).flatMap(([name, file]) =>
    (['core', 'rest'] as const).map((part) => [
      `virtual:${name}-${part}.css`,
      { file, part, id: path.join(path.dirname(file), `${name}.split-${part}.css`) },
    ]),
  ),
)
const byId = new Map(Object.values(IDS).map((entry) => [entry.id, entry]))

export const splitPrimeReactCss = (): Plugin => {
  const parts = new Map<string, ReturnType<typeof split>>()
  return {
    name: 'ayon:split-primereact-css',
    enforce: 'pre',
    resolveId: (id) => IDS[id]?.id ?? null,
    load(id) {
      const entry = byId.get(id)
      if (!entry) return null
      if (!parts.has(entry.file)) parts.set(entry.file, split(entry.file))
      return parts.get(entry.file)![entry.part]
    },
  }
}
