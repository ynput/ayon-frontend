import { expect, test } from '@playwright/test'
import { checkManifest } from '../../addon/src/validate'
import {
  getRegistry,
  registerManifests,
  setManifestsLoading,
  unregisterAddon,
} from '../../addon/src/registry'
import { checkSidebarGroups, unresolvedSidebarGroup } from '../../addon/src/sidebarGroups'
import type { DeclaredSidebarGroup } from '../../addon/src/sidebarGroups'
import { placePages } from '../../src/containers/Navigation/placePages'
import type { PageEntry } from '../../src/containers/Navigation/placePages'
import { KNOWN_PROJECT_PAGES, KNOWN_STUDIO_PAGES } from '../../src/containers/Navigation/knownPages'
import {
  filterNavigation,
  findActiveItem,
  fitDocked,
  splitAdminItems,
  itemLandingPath,
  sortForSidebar,
} from '../../src/containers/Navigation/filterNavigation'
import type { NavItem } from '../../src/containers/Navigation/types'
import {
  DEFAULT_PROJECT_PLACES,
  DEFAULT_STUDIO_PLACES,
  withDefaultPlaces,
} from '../../src/containers/Navigation/defaultPlaces'

const info = (name: string) => ({ name, version: '1.0.0', remote: name })
const addon = info('planner')
const loader = () => Promise.resolve({ default: () => null })
const page = (fields: object) => ({
  slot: 'studio.page',
  id: 'bookings',
  title: 'Plan',
  component: loader,
  ...fields,
})

const main = (): NavItem => ({
  id: 'my-work',
  label: 'My work',
  icon: 'person',
  section: 'main',
  tabs: [{ name: 'My tasks', path: '/dashboard/tasks', module: 'tasks' }],
})

const entry = (
  module: string,
  meta: PageEntry['meta'] = {},
  name = module,
  owner = 'planner',
): PageEntry => ({
  id: `addon:${owner}/${module}`,
  addon: owner,
  meta,
  tab: { name, module, path: `/dashboard/${module}` },
})

const declared = (owner: string, ...groups: object[]): DeclaredSidebarGroup[] =>
  checkSidebarGroups(info(owner), { sidebarGroups: groups }).groups

const PLANNER_GROUPS = declared('planner', {
  id: 'planner',
  title: 'Planner',
  icon: 'event_note',
  section: 'plan',
  order: 10,
})

const summary = (items: NavItem[]) =>
  items.map((item) => [item.id, item.label, item.icon, item.section, item.order])
const modules = (item: NavItem) => item.tabs.map((tab) => tab.module)

// the console warnings of `fn`
const warnings = (fn: () => unknown) => {
  const original = console.warn
  const lines: string[] = []
  console.warn = (line: string) => lines.push(line)
  try {
    fn()
  } finally {
    console.warn = original
  }
  return lines
}

test('a page names a group; other placement fields and a group that is no id keep the page', () => {
  for (const fields of [
    { group: 'planner' },
    { group: 'not a group!' },
    { group: 5 },
    // a manifest written for the fields pages had before sidebar groups
    {
      icon: 'event_note',
      section: 'plan',
      group: 'planner',
      groupTitle: 'Planner',
      order: 2,
      placement: 'tab',
    },
  ]) {
    const { contributions, skipped } = checkManifest(addon, { contributes: [page(fields)] })
    expect(skipped, JSON.stringify(fields)).toEqual([])
    expect(contributions, JSON.stringify(fields)).toHaveLength(1)
  }
})

test("an addon declares <addon> and <addon>/<name>; AYON's, another addon's and <addon>/<addon> are refused", () => {
  const { groups, skipped } = checkSidebarGroups(addon, {
    sidebarGroups: [
      { id: 'planner', title: 'Planner', icon: 'event_note', section: 'plan', order: 10 },
      { id: 'planner/capacity', title: 'Capacity' },
      { id: 'planner/planner', title: 'Planner again' },
      { id: 'timetracker', title: 'Time' },
      { id: 'timetracker/planner', title: 'Time' },
      { id: 'schedule', title: 'Schedule' },
      { id: 'planner', title: 'Twice' },
      { id: 'planner/no title' },
      { id: 'planner/notitle' },
      { id: 'planner/icon', title: 'Icon', icon: 'Event Note' },
      { id: 'planner/section', title: 'Section', section: 'admin' },
      { id: 'planner/order', title: 'Order', order: '2' },
    ],
  })
  expect(groups.map((group) => [group.id, group.owner.name])).toEqual([
    ['planner', 'planner'],
    ['planner/capacity', 'planner'],
  ])
  expect(skipped.map(({ group, reason }) => `${group}: ${reason}`)).toEqual([
    `planner/planner: the addon's main group is "planner"`,
    `timetracker: only addon "timetracker" can declare it: groups of addon "planner" are "planner" and "planner/<name>"`,
    `timetracker/planner: only addon "timetracker" can declare it: groups of addon "planner" are "planner" and "planner/<name>"`,
    `schedule: it is one of AYON's own groups`,
    `planner: addon "planner" already declares it`,
    `planner/no title: invalid id "planner/no title": use "planner" or "planner/<name>", <name> a letter, then letters, digits and _`,
    'planner/notitle: missing title',
    'planner/icon: icon "Event Note" is not a Material Symbols name',
    'planner/section: section "admin" is none of review, plan, pipeline, other',
    'planner/order: order must be a number',
  ])
  // another addon can't take the planner's id either
  expect(
    checkSidebarGroups(info('timetracker'), {
      sidebarGroups: [{ id: 'planner/planner', title: 'P' }],
    }).skipped[0].reason,
  ).toBe(
    'only addon "planner" can declare it: groups of addon "timetracker" are "timetracker" and "timetracker/<name>"',
  )
  // an addon name with dots
  expect(
    checkSidebarGroups(info('studio.tools'), {
      sidebarGroups: [
        { id: 'studio.tools', title: 'Tools' },
        { id: 'studio.tools/more', title: 'More' },
      ],
    }).groups.map((group) => group.id),
  ).toEqual(['studio.tools', 'studio.tools/more'])
})

test("pages join their addon's group: its title, icon, section and order, the tabs in page order", () => {
  const items = placePages(
    main(),
    [
      entry('bookings', { group: 'planner' }, 'Plan'),
      entry('resources', { group: 'planner' }, 'Resources'),
    ],
    {},
    PLANNER_GROUPS,
  )
  expect(summary(items)).toEqual([['group:planner/planner', 'Planner', 'event_note', 'plan', 10]])
  expect(modules(items[0])).toEqual(['bookings', 'resources'])
})

test("a page joins another addon's group, after the owner's pages", () => {
  const items = placePages(
    main(),
    [
      entry('capacity', { group: 'planner' }, 'Capacity', 'capacity'),
      entry('bookings', { group: 'planner' }, 'Plan'),
      entry('resources', { group: 'planner' }, 'Resources'),
    ],
    {},
    PLANNER_GROUPS,
  )
  expect(items.map((item) => item.id)).toEqual(['group:planner/planner'])
  expect(modules(items[0])).toEqual(['bookings', 'resources', 'capacity'])
})

test('a group with more than the main item: group:<addon>/<name>, defaults for what it leaves out', () => {
  const items = placePages(
    main(),
    [entry('capacity', { group: 'planner/capacity' }, 'Capacity')],
    {},
    declared('planner', { id: 'planner/capacity', title: 'Capacity' }),
  )
  expect(summary(items)).toEqual([
    ['group:planner/capacity', 'Capacity', 'extension', 'other', undefined],
  ])
})

test('overview: the page is a tab of the first item', () => {
  const first = main()
  const items = placePages(first, [entry('budget', { group: 'overview' }, 'Budget', 'budget')], {})
  expect(items).toEqual([])
  expect(modules(first)).toEqual(['tasks', 'budget'])
})

test("schedule: the page is a tab of AYON's Schedule item, the id layouts know", () => {
  const items = placePages(
    main(),
    [
      { ...entry('scheduler', { group: 'schedule' }, 'Schedule'), id: 'scheduler' },
      entry('capacity', { group: 'schedule' }, 'Capacity', 'capacity'),
    ],
    KNOWN_PROJECT_PAGES,
  )
  expect(summary(items)).toEqual([['scheduler', 'Schedule', 'calendar_month', 'plan', 10]])
  expect(modules(items[0])).toEqual(['scheduler', 'capacity'])
  // a planner whose page names no group keeps the same item, from AYON's table
  const old = placePages(
    main(),
    [{ ...entry('scheduler', {}, 'Schedule'), id: 'scheduler' }],
    KNOWN_PROJECT_PAGES,
  )
  expect(summary(old)).toEqual([['scheduler', 'Schedule', 'calendar_month', 'plan', 10]])
})

test('a page without a group, or with one no addon declares, gets its own item; AYON knows only pages without one', () => {
  const items = placePages(
    main(),
    [
      // AYON's table knows these modules
      entry('bookings', {}, 'Plan'),
      entry('reports', { group: 'reports' }, 'Reports', 'reports'),
      entry('time', { group: 'timetracker/nope' }, 'Time', 'timetracker'),
      entry('budget', { group: 'not a group!' }, 'Budget', 'budget'),
      entry('invoices', {}, 'Invoices', 'budget'),
    ],
    { ...KNOWN_STUDIO_PAGES, ...KNOWN_PROJECT_PAGES },
    PLANNER_GROUPS,
  )
  expect(summary(items)).toEqual([
    ['group:planner/planner', 'Planner', 'event_note', 'plan', 10],
    ['addon:reports/reports', 'Reports', 'extension', 'other', undefined],
    ['addon:timetracker/time', 'Time', 'extension', 'other', undefined],
    ['addon:budget/budget', 'Budget', 'extension', 'other', undefined],
    ['addon:budget/invoices', 'Invoices', 'extension', 'other', undefined],
  ])
})

test('an unknown group: a malformed id and a well-formed one say different things', () => {
  expect(unresolvedSidebarGroup('planner', PLANNER_GROUPS)).toBeUndefined()
  expect(unresolvedSidebarGroup('overview', [])).toBeUndefined()
  expect(unresolvedSidebarGroup(undefined, [])).toBeUndefined()
  expect(unresolvedSidebarGroup('not a group!', [])).toBe(
    '"not a group!" is not a sidebar group id: use "overview", "schedule", "<addon>" or "<addon>/<name>"',
  )
  expect(unresolvedSidebarGroup('planner/x y', [])).toContain('is not a sidebar group id')
  expect(unresolvedSidebarGroup('planner/capacity', PLANNER_GROUPS, ['planner'])).toBe(
    'addon "planner" doesn\'t declare sidebar group "planner/capacity"',
  )
  expect(unresolvedSidebarGroup('budget', [], ['planner'])).toBe(
    'sidebar group "budget" is addon "budget"\'s, which isn\'t here',
  )
})

test.describe('the registry', () => {
  const capacity = info('capacity')
  const planner = info('planner')
  const joining = { contributes: [page({ id: 'capacity', title: 'Capacity', group: 'planner' })] }
  // a planner that declares its group and has no studio page
  const owner = {
    sidebarGroups: [{ id: 'planner', title: 'Planner', icon: 'event_note', section: 'plan' }],
    contributes: [],
  }

  test.afterEach(() => {
    unregisterAddon(capacity.name)
    unregisterAddon(planner.name)
    setManifestsLoading(false)
  })

  test('a late owner without pages moves the pages that join its group into it', () => {
    setManifestsLoading(false)
    const place = () =>
      placePages(
        main(),
        getRegistry()
          .contributions.filter((c) => c.addon.name === 'capacity')
          .map((c) => entry(c.id, { group: c.group as string }, c.title as string, c.addon.name)),
        {},
        getRegistry().sidebarGroups,
      ).map((item) => item.id)

    registerManifests([{ addon: capacity, manifest: joining }])
    expect(place()).toEqual(['addon:capacity/capacity'])
    registerManifests([{ addon: planner, manifest: owner }])
    expect(place()).toEqual(['group:planner/planner'])
    // the same groups again keep the same list
    const groups = getRegistry().sidebarGroups
    registerManifests([{ addon: capacity, manifest: joining }])
    expect(getRegistry().sidebarGroups).toBe(groups)
  })

  test('the warning about a group no addon declares waits until every manifest is in, once', () => {
    setManifestsLoading(true)
    expect(warnings(() => registerManifests([{ addon: capacity, manifest: joining }]))).toEqual([])
    const line =
      '[addon capacity] studio.page "capacity": sidebar group "planner" is addon "planner"\'s, which isn\'t here: the page gets a sidebar item of its own'
    expect(warnings(() => setManifestsLoading(false))).toEqual([line])
    expect(warnings(() => registerManifests([{ addon: capacity, manifest: joining }]))).toEqual([])
    // its owner arrives: nothing to say
    expect(warnings(() => registerManifests([{ addon: planner, manifest: owner }]))).toEqual([])
  })

  test('a refused declaration warns, naming both addons', () => {
    setManifestsLoading(false)
    const lines = warnings(() =>
      registerManifests([
        {
          addon: capacity,
          manifest: { sidebarGroups: [{ id: 'planner', title: 'Mine' }], contributes: [] },
        },
      ]),
    )
    expect(lines).toEqual([
      '[addon capacity] skipped sidebar group "planner": only addon "planner" can declare it: groups of addon "capacity" are "capacity" and "capacity/<name>"',
    ])
  })
})

test('known pages follow the built-in map, unknown ones go to other', () => {
  const items = placePages(
    main(),
    [entry('bookings', {}, 'Plan'), entry('resources', {}, 'Resources'), entry('invoices')],
    KNOWN_STUDIO_PAGES,
  )
  expect(items.map((item) => [item.id, item.label, item.icon, item.section])).toEqual([
    ['group:planner/planner', 'Planner', 'event_note', 'plan'],
    ['addon:planner/invoices', 'invoices', 'extension', 'other'],
  ])
})

test('a page the built-in map renames gets the new name on its item and tab', () => {
  const [item] = placePages(
    main(),
    [
      {
        id: 'classic:archival_tool',
        tab: { name: 'ArchivalTool', module: 'archival_tool', path: '/a' },
      },
    ],
    KNOWN_PROJECT_PAGES,
  )
  expect([item.label, item.tabs[0].name, item.section]).toEqual([
    'Archival',
    'Archival',
    'pipeline',
  ])
})

const item = (
  id: string,
  section: NavItem['section'],
  tabs: NavItem['tabs'],
  extra = {},
): NavItem => ({
  id,
  label: id,
  icon: 'extension',
  section,
  tabs,
  ...extra,
})

test('the sidebar orders items by section, then order, then registry order', () => {
  const items = [
    item('other', 'other', []),
    item('time', 'plan', [], { order: 2 }),
    item('schedule', 'plan', []),
    item('reports', 'plan', [], { order: 1 }),
    item('production', 'main', []),
  ]
  expect(sortForSidebar(items).map((i) => i.id)).toEqual([
    'production',
    'reports',
    'time',
    'schedule',
    'other',
  ])
})

test('an item shows when the user can open one of its tabs', () => {
  const access = { manager: false, admin: false }
  const items = [
    item('settings', 'admin', [
      { name: 'Studio', path: '/settings/studio', accessLevels: ['manager'] },
      { name: 'Site', path: '/settings/site', accessLevels: [] },
    ]),
    item('events', 'admin', [{ name: 'Events', path: '/events', accessLevels: ['manager'] }]),
    item('browser', 'main', [{ name: 'Browser', path: '/b', enabled: false }]),
  ]
  expect(filterNavigation(items, access).map((i) => i.id)).toEqual(['settings'])
  expect(filterNavigation(items, access, { hidden: ['settings'] })).toEqual([])
  expect(itemLandingPath({ ...items[0], landing: 'studio' }, access)).toBe('/settings/site')
  expect(itemLandingPath(items[0], { manager: true, admin: false })).toBe('/settings/studio')
})

test('a disabled item shows without tabs, opens nothing and is never active', () => {
  const access = { manager: false, admin: false }
  const review = item('reviews', 'review', [], { disabled: 'Not set up' })
  expect(filterNavigation([review], access)).toEqual([review])
  expect(filterNavigation([review], access, { hidden: ['reviews'] })).toEqual([])
  expect(itemLandingPath(review, access)).toBeUndefined()
  expect(findActiveItem([review], '/dashboard/reviews')).toBeUndefined()
})

test('the active item holds the path in a tab or a match prefix', () => {
  const items = [
    item('production', 'main', [
      { path: '/projects/p/overview' },
      { path: '/projects/p/products' },
    ]),
    item('reviews', 'review', [{ path: '/projects/p/reviews' }]),
    item('projects', 'admin', [{ path: '/manageProjects/projectSettings' }], {
      match: ['/manageProjects'],
    }),
  ]
  expect(findActiveItem(items, '/projects/p/products')?.id).toBe('production')
  expect(findActiveItem(items, '/projects/p/reviews/abc')?.id).toBe('reviews')
  expect(findActiveItem(items, '/projects/p/reviewsX')).toBeUndefined()
  expect(findActiveItem(items, '/manageProjects/anatomy')?.id).toBe('projects')
})

test('a layout promotes admin items to the sidebar; the rest go in the Admin menu', () => {
  const items = ['settings', 'projects', 'events', 'services', 'market'].map((id) =>
    item(id, 'admin', [{ path: `/${id}` }]),
  )
  const ids = (list: NavItem[]) => list.map((i) => i.id)
  const defaults = splitAdminItems(items)
  expect(ids(defaults.docked)).toEqual(['settings', 'projects', 'events'])
  expect(ids(defaults.folded)).toEqual(['services', 'market'])
  // in the layout's order
  const promoted = splitAdminItems(items, { promoted: ['services', 'settings'] })
  expect(ids(promoted.docked)).toEqual(['services', 'settings'])
  expect(ids(promoted.folded)).toEqual(['projects', 'events', 'market'])
})

test('admin pages that do not fit go into the Admin menu from the bottom, the button counted', () => {
  const heights = { a: 40, b: 40, c: 40 }
  const fit = (space: number, menuShown = false) =>
    fitDocked({ ids: ['a', 'b', 'c'], heights, space, button: 40, menuShown })
  // divider 9, each page 40 + a 2px gap
  expect(fit(Infinity)).toBe(3)
  expect(fit(135)).toBe(3)
  // the menu shows anyway: its button needs room too
  expect(fit(135, true)).toBe(2)
  // a page that goes brings the button, as high as a page: one more goes
  expect(fit(134)).toBe(1)
  expect(fit(50)).toBe(0)
  // not measured yet: all stay
  expect(fitDocked({ ids: ['a', 'x'], heights, space: 10, button: 40, menuShown: true })).toBe(2)
  // no pages on the sidebar: none, whatever the room
  expect(fitDocked({ ids: [], heights, space: 5, button: 40, menuShown: true })).toBe(0)
})

test("AYON's own addons keep their places, faded with why when they aren't usable", () => {
  const items = [
    item('production', 'main', [{ name: 'Overview', path: '/o' }]),
    item('reviews', 'review', [{ name: 'Review', path: '/r' }]),
    item('reports', 'plan', [{ name: 'Reports', path: '/rep' }]),
  ]
  const missing = (addon: string) =>
    ['review', 'reports', 'storyboards'].includes(addon)
      ? { reason: `no ${addon}`, needsLicense: addon === 'review' || undefined }
      : null
  const placed = withDefaultPlaces(items, DEFAULT_PROJECT_PLACES, missing)
  const byId = (id: string) => placed.find((i) => i.id === id)
  // a missing addon with a splash page keeps it; one without opens nothing
  expect(byId('reviews')).toMatchObject({
    disabled: 'no review',
    needsLicense: true,
    tabs: [{ path: '/r' }],
  })
  expect(byId('reports')).toMatchObject({ disabled: 'no reports', tabs: [] })
  expect(byId('reports')?.needsLicense).toBeFalsy()
  // a missing addon without an item gets its place
  expect(byId('addon:storyboards/storyboards')).toMatchObject({
    disabled: 'no storyboards',
    section: 'pipeline',
    tabs: [],
  })
  // an addon that is here and has no item yet adds nothing in a project
  expect(byId('addon:timetracker/time')).toBeUndefined()
  // the default order: Schedule, Time and Reports; Storyboards first in the pipeline
  expect(sortForSidebar(placed).map((i) => i.id)).toEqual([
    'production',
    'reviews',
    'reports',
    'addon:storyboards/storyboards',
  ])
})

test('on Home, only addons with a studio page keep a place', () => {
  const home = withDefaultPlaces([item('my-work', 'main', [])], DEFAULT_STUDIO_PLACES, () => null)
  expect(home.map((i) => i.id)).toEqual(['my-work'])
  const missing = withDefaultPlaces([item('my-work', 'main', [])], DEFAULT_STUDIO_PLACES, () => ({
    reason: 'not here',
  }))
  expect(missing.map((i) => i.id)).toEqual([
    'my-work',
    'group:planner/planner',
    'addon:timetracker/time',
  ])
})
