import { expect, test } from '@playwright/test'
import { spawnSync } from 'child_process'
import path from 'path'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { checkManifest, formatSkipped } from '../../addon/src/validate'
import { menuItemsAt } from '../../addon/src/menus'
import { matchesShortcut, parseShortcut } from '../../addon/src/shortcuts'
import { useSlot } from '../../addon/src/useSlot'
import { SlotReactContext } from '../../addon/src/SlotContextInstance'
import {
  detailsPanelMenuItem,
  entityMenuItem,
  listDetailsTab,
  listsMenuItem,
  projectListMenuItem,
  slicerMenuItem,
} from '../../addon/src/slotHelpers'
import { SLOTS } from '../../addon/src/slots'

const addon = { name: 'my-addon', version: '1.0.0', remote: 'my_addon' }
const loader = () => Promise.resolve({ default: () => null })
const slots = {
  'test.page': { version: 1, required: ['title'], pieces: ['component'] },
  'test.menuItem': { version: 1, required: ['label'], pieces: ['run'], optionalPieces: ['when'] },
}

test('a manifest registers its contributions keyed by addon', () => {
  const { contributions, skipped } = checkManifest(
    addon,
    {
      contributes: [
        { slot: 'test.page', id: 'budget', title: 'Budget', component: loader },
        { slot: 'test.menuItem', id: 'send', label: 'Send', run: loader },
      ],
    },
    slots,
  )
  expect(skipped).toEqual([])
  expect(contributions.map((c) => [c.key, c.slot, c.addon.name])).toEqual([
    ['my-addon.budget', 'test.page', 'my-addon'],
    ['my-addon.send', 'test.menuItem', 'my-addon'],
  ])
})

// a newer addon on an older AYON: the rest of the addon still works
test('a contribution to an unknown slot is skipped and named', () => {
  const { contributions, skipped } = checkManifest(
    addon,
    {
      contributes: [
        { slot: 'future.slot', id: 'later', title: 'Later', component: loader },
        { slot: 'test.page', id: 'budget', title: 'Budget', component: loader },
      ],
    },
    slots,
  )
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.budget'])
  expect(skipped).toHaveLength(1)
  expect(formatSkipped(skipped[0])).toBe(
    '[addon my-addon] skipped contribution "later" for slot "future.slot": this AYON version has no such slot, and no addon in the bundle declares it (it would be addon "future")',
  )
})

test('invalid ids, missing fields and pieces, and duplicates are skipped', () => {
  const { contributions, skipped } = checkManifest(
    addon,
    {
      contributes: [
        { slot: 'test.page', id: 'has-dash', title: 'A', component: loader },
        { slot: 'test.page', id: 'noTitle', component: loader },
        { slot: 'test.page', id: 'noComponent', title: 'B' },
        { slot: 'test.menuItem', id: 'badWhen', label: 'C', run: loader, when: true },
        { slot: 'test.page', id: 'ok', title: 'D', component: loader },
        { slot: 'test.page', id: 'ok', title: 'E', component: loader },
      ],
    },
    slots,
  )
  expect(contributions.map((c) => c.id)).toEqual(['ok'])
  expect(skipped.map((s) => [s.id, s.reason.split(':')[0]])).toEqual([
    ['has-dash', 'invalid id "has-dash"'],
    ['noTitle', 'missing title'],
    ['noComponent', 'component must be a loader'],
    ['badWhen', 'when must be a loader'],
    ['ok', 'duplicate id in slot "test.page"'],
  ])
})

// the real page slots: access and viewType are checked when set
test('pages with an invalid access or view type are skipped', () => {
  const page = { slot: 'project.page', title: 'Budget', component: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...page, id: 'plain' },
      { ...page, id: 'withViews', viewType: 'my-addon.budget', access: 'manager' },
      { ...page, id: 'badViewType', viewType: 'my budget' },
      { ...page, id: 'badAccess', access: 'managers' },
      { ...page, slot: 'studio.page', id: 'numberViewType', viewType: 3 },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['plain', 'withViews'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['badViewType', 'invalid viewType "my budget"'],
    ['badAccess', 'invalid access "managers"'],
    ['numberViewType', 'invalid viewType 3'],
  ])
})

test('menu items are placed at the top or bottom and sorted by order', () => {
  const items = [
    { key: 'a', position: 'top' as const, order: 2 },
    { key: 'b' },
    { key: 'c', position: 'top' as const },
    { key: 'd', position: 'bottom' as const, order: -1 },
    { key: 'e', position: 'top' as const, order: 2 },
  ]
  expect(menuItemsAt(items, 'top').map((i) => i.key)).toEqual(['c', 'a', 'e'])
  expect(menuItemsAt(items, 'bottom').map((i) => i.key)).toEqual(['d', 'b'])

  const { skipped } = checkManifest(addon, {
    contributes: [
      { slot: 'entityMenuItem', id: 'ok', label: 'A', icon: 'link', run: loader, position: 'top' },
      {
        slot: 'entityMenuItem',
        id: 'bad',
        label: 'B',
        icon: 'link',
        run: loader,
        position: 'first',
      },
    ],
  })
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([['bad', 'invalid position "first"']])
})

test('header and toolbar items have exactly one action and an icon unless they draw themselves', () => {
  const header = { slot: 'header.item', label: 'Comments', placement: 'left' }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...header, id: 'goes', icon: 'chat', to: '/dashboard/comments' },
      { ...header, id: 'opens', icon: 'chat', dialog: loader },
      { ...header, id: 'own', component: loader },
      { ...header, id: 'none', icon: 'chat' },
      { ...header, id: 'two', icon: 'chat', run: loader, menu: loader },
      { ...header, id: 'noIcon', run: loader },
      { ...header, id: 'relative', icon: 'chat', to: 'dashboard' },
      { slot: 'projectTable.toolbarItem', id: 'menu', icon: 'more_vert', menu: loader },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['goes', 'opens', 'own', 'menu'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['none', 'set exactly one of to, run, dialog, menu, popover, component (it has none)'],
    ['two', 'set exactly one of to, run, dialog, menu, popover, component (it has run, menu)'],
    ['noIcon', 'missing icon'],
    ['relative', 'invalid to "dashboard"'],
  ])
})

test('a popover may have its button drawn by a component, nothing else goes with it', () => {
  const header = { slot: 'header.item', label: 'Timer', placement: 'right' }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...header, id: 'popover', icon: 'timer', popover: loader },
      { ...header, id: 'ownButton', component: loader, popover: loader },
      { ...header, id: 'withDialog', icon: 'timer', popover: loader, dialog: loader },
      { ...header, id: 'ownButtonAndMenu', component: loader, popover: loader, menu: loader },
      { ...header, id: 'noIcon', popover: loader },
      { ...header, id: 'notLoader', icon: 'timer', popover: 'TimerPopover' },
      { slot: 'projectTable.toolbarItem', id: 'toolbar', icon: 'timer', popover: loader },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['popover', 'ownButton', 'toolbar'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    [
      'withDialog',
      'set exactly one of to, run, dialog, menu, popover, component (it has dialog, popover)',
    ],
    [
      'ownButtonAndMenu',
      'set exactly one of to, run, dialog, menu, popover, component (it has menu, popover, component)',
    ],
    ['noIcon', 'missing icon'],
    ['notLoader', "popover must be a loader: () => import('./File')"],
  ])
})

test('a service has an id and a component', () => {
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { slot: 'app.service', id: 'timer', component: loader },
      { slot: 'app.service', id: 'noComponent' },
      { slot: 'app.service', id: 'timer', component: loader },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.timer'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['noComponent', "component must be a loader: () => import('./File')"],
    ['timer', 'duplicate id in slot "app.service"'],
  ])
})

test('routes have a path of names and params that starts with a name', () => {
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { slot: 'project.route', id: 'editor', path: 'storyboards/:sessionId', component: loader },
      { slot: 'project.route', id: 'rest', path: 'storyboards/files/*', component: loader },
      { slot: 'studio.route', id: 'board', path: 'board', component: loader },
      { slot: 'project.route', id: 'noPath', component: loader },
      { slot: 'project.route', id: 'slash', path: '/storyboards', component: loader },
      { slot: 'studio.route', id: 'param', path: ':id', component: loader },
      { slot: 'studio.route', id: 'midStar', path: 'a/*/b', component: loader },
      { slot: 'project.route', id: 'project', path: 'x/:projectName', component: loader },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['editor', 'rest', 'board'])
  const shape = (path: string) =>
    `path "${path}" must be names and :params joined by /, starting with a name, e.g. "storyboards/:sessionId"`
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['noPath', 'missing path'],
    ['slash', shape('/storyboards')],
    ['param', shape(':id')],
    ['midStar', shape('a/*/b')],
    ['project', 'path can\'t have a ":projectName" param: AYON\'s route has it already'],
  ])
})

test('user details sections and menu items check their selection and flags', () => {
  const section = { slot: 'userDetails.section', title: 'Rates', component: loader }
  const item = { slot: 'userDetails.menuItem', label: 'Send', icon: 'send', run: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...section, id: 'rates' },
      { ...section, id: 'single', selection: 'single', serviceUsers: true },
      { ...section, id: 'noTitle', title: undefined },
      { ...section, id: 'badSelection', selection: 'some' },
      { ...section, id: 'badService', serviceUsers: 'yes' },
      { ...item, id: 'send', position: 'top', selection: 'multi' },
      { ...item, id: 'noIcon', icon: undefined },
      { ...item, id: 'badPosition', position: 'middle' },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual([
    'my-addon.rates',
    'my-addon.single',
    'my-addon.send',
  ])
  expect(skipped.map((s) => s.id)).toEqual([
    'noTitle',
    'badSelection',
    'badService',
    'noIcon',
    'badPosition',
  ])
  expect(skipped.find((s) => s.id === 'badService')?.reason).toBe(
    'serviceUsers must be true or false',
  )
})

test('profile sections need a title and check powerFeature', () => {
  const section = { slot: 'profile.section', title: 'API keys', component: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...section, id: 'keys', order: 2 },
      { ...section, id: 'power', powerFeature: true },
      { ...section, id: 'noTitle', title: undefined },
      { ...section, id: 'badPower', powerFeature: 'yes' },
      { ...section, id: 'noComponent', component: undefined },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.keys', 'my-addon.power'])
  expect(skipped.map((s) => s.id)).toEqual(['noTitle', 'badPower', 'noComponent'])
  expect(skipped.find((s) => s.id === 'badPower')?.reason).toBe(
    'powerFeature must be true or false',
  )
})

test('settings sections and tabs need a component and check powerFeature', () => {
  const section = { slot: 'addonSettings.section', component: loader }
  const tab = { slot: 'addonSettings.tab', label: 'History', icon: 'history', component: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...section, id: 'section' },
      { ...section, id: 'noComponent', component: undefined },
      { ...tab, id: 'tab', powerFeature: true },
      { ...tab, id: 'noLabel', label: undefined },
      { ...tab, id: 'badPower', powerFeature: 'yes' },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.section', 'my-addon.tab'])
  expect(skipped.map((s) => s.id)).toEqual(['noComponent', 'noLabel', 'badPower'])
})

test('bundles histories need a component and check powerFeature', () => {
  const history = { slot: 'bundles.section', component: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...history, id: 'history' },
      { ...history, id: 'power', powerFeature: true },
      { ...history, id: 'noComponent', component: undefined },
      { ...history, id: 'badPower', powerFeature: 'yes' },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.history', 'my-addon.power'])
  expect(skipped.map((s) => s.id)).toEqual(['noComponent', 'badPower'])
})

test('list details tabs need a label, an icon and a component', () => {
  const tab = { slot: 'listDetails.tab', label: 'Time', icon: 'schedule', component: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...tab, id: 'time' },
      { ...tab, id: 'noLabel', label: undefined },
      { ...tab, id: 'noIcon', icon: undefined },
      { ...tab, id: 'noComponent', component: undefined },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.time'])
  expect(skipped.map((s) => s.id)).toEqual(['noLabel', 'noIcon', 'noComponent'])
})

test('list details tabs for some list types need version 2, which the helper stamps', () => {
  const fields = { label: 'Time', icon: 'schedule', component: loader }
  const reviews = listDetailsTab({ ...fields, id: 'reviews', entityListTypes: ['review-session'] })
  const all = listDetailsTab({ ...fields, id: 'all' })
  expect(reviews).toMatchObject({ slot: 'listDetails.tab', slotVersion: 2 })
  expect(all).not.toHaveProperty('slotVersion')

  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      reviews,
      all,
      { ...reviews, id: 'newer', slotVersion: 3 },
      { ...reviews, id: 'badTypes', entityListTypes: 'review-session' },
    ],
  })
  expect(contributions.map((c) => c.key)).toEqual(['my-addon.reviews', 'my-addon.all'])
  expect(skipped.map((s) => s.id)).toEqual(['newer', 'badTypes'])
  expect(skipped.find((s) => s.id === 'badTypes')?.reason).toBe(
    'entityListTypes must be a list of list types',
  )
})

test('menu items run code or open a dialog, which needs version 2 (the helpers stamp it)', () => {
  const fields = { label: 'Links', icon: 'hub' }
  const opens = entityMenuItem({ ...fields, id: 'opens', dialog: loader })
  const runs = entityMenuItem({ ...fields, id: 'runs', run: loader })
  expect(opens).toMatchObject({ slot: 'entityMenuItem', slotVersion: 2 })
  expect(runs).not.toHaveProperty('slotVersion')
  expect(detailsPanelMenuItem({ ...fields, id: 'panel', dialog: loader })).toMatchObject({
    slotVersion: 2,
  })
  expect(slicerMenuItem({ ...fields, id: 'slicer', dialog: loader })).toMatchObject({
    slotVersion: 2,
  })
  expect(projectListMenuItem({ ...fields, id: 'projects', dialog: loader })).toMatchObject({
    slotVersion: 2,
  })
  expect(listsMenuItem({ ...fields, id: 'lists', dialog: loader })).toMatchObject({
    slotVersion: 2,
  })

  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      opens,
      runs,
      listsMenuItem({ ...fields, id: 'listDialog', pinned: true, dialog: loader }),
      { slot: 'slicer.menuItem', ...fields, id: 'both', run: loader, dialog: loader },
      { slot: 'projectList.menuItem', ...fields, id: 'neither' },
      { slot: 'detailsPanel.menuItem', ...fields, id: 'none' },
      { ...opens, id: 'big', dialogSize: 'huge' },
      { ...opens, id: 'headerless', dialogHeader: 'no' },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['opens', 'runs', 'listDialog'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['both', 'set exactly one of run, dialog (it has run, dialog)'],
    ['neither', 'set exactly one of run, dialog (it has none)'],
    ['none', 'set exactly one of run, dialog (it has none)'],
    ['big', 'invalid dialogSize "huge"'],
    ['headerless', 'dialogHeader must be true or false'],
  ])

  // an AYON from before the dialog skips the item and says to update
  const before = { ...SLOTS, entityMenuItem: { ...SLOTS.entityMenuItem, version: 1 } }
  expect(checkManifest(addon, { contributes: [opens] }, before).skipped[0].reason).toBe(
    'it was built for version 2 of the slot, but this AYON version has version 1: update AYON',
  )
})

test("an activity header item is a header button that can also be in the header's menu", () => {
  const item = { slot: 'activityFeed.headerItem', label: 'Export comments', icon: 'download' }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...item, id: 'inMenu', position: 'top', order: 1, dialog: loader },
      { ...item, id: 'button', pinned: true, entityTypes: ['task'], run: loader },
      { ...item, id: 'popover', popover: loader },
      { ...item, id: 'link', to: '/dashboard/comments' },
      { ...item, id: 'pinnedText', pinned: 'yes', run: loader },
      { ...item, id: 'middle', position: 'middle', run: loader },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['inMenu', 'button', 'popover', 'link'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['pinnedText', 'pinned must be true or false'],
    ['middle', 'invalid position "middle"'],
  ])
})

test("table shortcuts have one action and keys that parse and aren't the table's own", () => {
  const shortcut = { slot: 'table.shortcut', label: 'Copy row', run: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...shortcut, id: 'plain', keys: 'g' },
      { ...shortcut, id: 'combo', keys: 'shift+mod+c' },
      { slot: 'table.shortcut', id: 'opens', label: 'Open', keys: 'alt+1', dialog: loader },
      { slot: 'table.shortcut', id: 'none', label: 'Nothing', keys: 'h' },
      { ...shortcut, id: 'garbled', keys: 'shift+hyper+c' },
      { ...shortcut, id: 'copy', keys: 'mod+c' },
      { ...shortcut, id: 'redo', keys: 'shift+mod+z' },
      { ...shortcut, id: 'rename', keys: 'r' },
      { ...shortcut, id: 'arrow', keys: 'shift+down' },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['plain', 'combo', 'opens'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['none', 'set exactly one of run, dialog (it has none)'],
    ['garbled', 'keys "shift+hyper+c" is not a key combination, e.g. "g" or "shift+mod+c"'],
    ['copy', `keys "mod+c" is one of AYON's own table keys`],
    ['redo', `keys "shift+mod+z" is one of AYON's own table keys`],
    ['rename', `keys "r" is one of AYON's own table keys`],
    ['arrow', `keys "shift+down" is one of AYON's own table keys`],
  ])

  // Node has no navigator, so `mod` is Ctrl; letters match by place, whatever Shift or Alt types
  const key = {
    key: 'C',
    code: 'KeyC',
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: true,
  }
  expect(matchesShortcut(key, parseShortcut('shift+mod+c')!)).toBe(true)
  expect(matchesShortcut(key, parseShortcut('mod+c')!)).toBe(false)
  expect(
    matchesShortcut(
      { ...key, key: '©', ctrlKey: false, shiftKey: false, altKey: true },
      parseShortcut('alt+c')!,
    ),
  ).toBe(true)
  expect(
    matchesShortcut(
      { ...key, key: 'F2', code: 'F2', ctrlKey: false, shiftKey: false },
      parseShortcut('f2')!,
    ),
  ).toBe(true)
})

test('a details panel item is pinned with true or false', () => {
  const item = { slot: 'detailsPanel.menuItem', label: 'Copy link', icon: 'add_link', run: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...item, id: 'pinned', pinned: true },
      { ...item, id: 'yes', pinned: 'yes' },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['pinned'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([['yes', 'pinned must be true or false']])
})

test('a project list, lists or slicer item is pinned with true or false, a lists item for list types', () => {
  const projects = { slot: 'projectList.menuItem', label: 'Export', icon: 'download', run: loader }
  const lists = { slot: 'lists.menuItem', label: 'Export', icon: 'download', run: loader }
  const slicer = { slot: 'slicer.menuItem', label: 'Export', icon: 'download', run: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...projects, id: 'pinned', pinned: true },
      { ...projects, id: 'yes', pinned: 'yes' },
      { ...lists, id: 'reviews', pinned: false, entityListTypes: ['review-session'] },
      { ...lists, id: 'oneType', entityListTypes: 'generic' },
      { ...slicer, id: 'slicerPinned', pinned: true },
      { ...slicer, id: 'slicerOne', pinned: 1 },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['pinned', 'reviews', 'slicerPinned'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['yes', 'pinned must be true or false'],
    ['oneType', 'entityListTypes must be a list of list types'],
    ['slicerOne', 'pinned must be true or false'],
  ])
})

test('a table column sits in a named submenu or at the top level', () => {
  const column = { slot: 'tableColumn', label: 'Due in', cell: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...column, id: 'own' },
      { ...column, id: 'named', menu: 'Production' },
      { ...column, id: 'top', menu: false },
      { ...column, id: 'blank', menu: ' ' },
      { ...column, id: 'yes', menu: true },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['own', 'named', 'top'])
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['blank', 'menu must be a name or false'],
    ['yes', 'menu must be a name or false'],
  ])
})

test('a table column lists tag types or { type, id } tags, and has values to refresh', () => {
  const column = { slot: 'tableColumn', label: 'Time logged', cell: loader, fetchValues: loader }
  const { contributions, skipped } = checkManifest(addon, {
    contributes: [
      { ...column, id: 'types', providesTags: ['myaddonLog', 'task'] },
      {
        ...column,
        id: 'ids',
        providesTags: [
          { type: 'myaddonLog', id: 'LIST' },
          { type: 'task', id: 1 },
        ],
      },
      { ...column, id: 'one', providesTags: 'myaddonLog' },
      { ...column, id: 'blank', providesTags: [''] },
      { ...column, id: 'noType', providesTags: [{ id: 'LIST' }] },
      { ...column, id: 'noValues', fetchValues: undefined, providesTags: ['myaddonLog'] },
    ],
  })
  expect(contributions.map((c) => c.id)).toEqual(['types', 'ids'])
  const badTags =
    "providesTags must be a list of tag types or { type, id } tags, e.g. ['myaddonItem']"
  expect(skipped.map((s) => [s.id, s.reason])).toEqual([
    ['one', badTags],
    ['blank', badTags],
    ['noType', badTags],
    ['noValues', 'providesTags needs fetchValues: the tags refresh its values'],
  ])
})

test('a manifest without a contributes list is reported', () => {
  const { contributions, skipped } = checkManifest(addon, { default: {} }, slots)
  expect(contributions).toEqual([])
  expect(skipped[0].reason).toContain('no "contributes" list')
})

const renderInSlot = (slot: string | null, asked: string | string[]) => {
  const Probe = () => {
    useSlot(asked as never)
    return null
  }
  const contribution = { slot: slot || '', id: 'tab', key: 'my-addon.tab', addon }
  const element = slot
    ? createElement(
        SlotReactContext.Provider,
        { value: { slot, value: { slot }, contribution } },
        createElement(Probe),
      )
    : createElement(Probe)
  return () => renderToString(element)
}

test('useSlot in another slot throws an error naming both slots', () => {
  expect(renderInSlot('detailsPanel.tab', 'project.page')).toThrow(
    "useSlot('project.page') was called in a component rendered in slot 'detailsPanel.tab' (my-addon.tab)",
  )
  expect(renderInSlot('detailsPanel.tab', ['project.page', 'studio.page'])).toThrow(
    "useSlot(['project.page', 'studio.page']) was called in a component rendered in slot 'detailsPanel.tab'",
  )
  expect(renderInSlot(null, 'project.page')).toThrow(
    "useSlot('project.page') was called outside any addon slot",
  )
  expect(renderInSlot('project.page', ['project.page', 'studio.page'])).not.toThrow()
})

// agents read the shipped AGENTS.md: it must match SlotMap
test('addon/AGENTS.md is generated from the current SlotMap', () => {
  const result = spawnSync(process.execPath, ['addon/scripts/generate-docs.mjs', '--check'], {
    cwd: path.join(__dirname, '../..'),
    encoding: 'utf8',
  })
  expect(`${result.stdout}${result.stderr}`).toContain('up to date')
  expect(result.status).toBe(0)
})
