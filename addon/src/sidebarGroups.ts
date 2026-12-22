// Sidebar groups: the sidebar items addon pages are tabs of. An addon declares its own once, in its
// manifest (`sidebarGroups`); a page names the group it joins (`group`), its addon's or another's.
// AYON has two of its own, `overview` and `schedule`. Without a group that resolves, a page gets an
// item of its own.
import type { AddonInfo } from './contributions'

/** The sidebar section an item goes in. */
export type SidebarSection = 'review' | 'plan' | 'pipeline' | 'other'

/**
 * The sidebar groups pages can join: AYON's, and those contract packages add for their addon:
 *
 * ```ts
 * declare module '@ynput/ayon-addon' {
 *   interface SidebarGroupMap { planner: true }
 * }
 * ```
 */
export interface SidebarGroupMap {
  /** the first sidebar item: Overview in a project, My work on Home */
  overview: true
  /** Schedule in a project: without the planner addon, its page explains the planner */
  schedule: true
}

/**
 * A sidebar group's id. Those in `SidebarGroupMap` autocomplete; TypeScript takes any other string
 * too (the group of an addon whose contract package isn't installed), and `ayon-addon check` warns
 * about one that no addon declares.
 */
export type SidebarGroupId = keyof SidebarGroupMap | (string & {})

/** A sidebar item an addon declares (`sidebarGroups` in its manifest), for pages to join. */
export interface SidebarGroup {
  /**
   * `<addon>` for the addon's main item, `<addon>/<name>` for more, with the addon's own name;
   * `<name>` is a letter, then letters, digits and `_`
   */
  id: string
  /** the item's label, e.g. `Planner` */
  title: string
  /** the item's icon, a Material Symbols name such as `event_note`. Default `extension` */
  icon?: string
  /** the sidebar section of the item: `review`, `plan`, `pipeline` or `other` (the default) */
  section?: SidebarSection
  /** the item's place in its section: lower first; items without one follow */
  order?: number
}

/** AYON's own groups: no addon can declare these. */
export const BUILT_IN_SIDEBAR_GROUPS: readonly (keyof SidebarGroupMap)[] = ['overview', 'schedule']

/** A sidebar group an addon declared, and that addon. */
export interface DeclaredSidebarGroup extends SidebarGroup {
  owner: AddonInfo
}

/** A sidebar group declaration the host did not register, and why. */
export interface SkippedSidebarGroup {
  addon: string
  group?: string
  reason: string
}

export interface SidebarGroupCheck {
  groups: DeclaredSidebarGroup[]
  skipped: SkippedSidebarGroup[]
}

/** The part of a group id an addon chooses: `<addon>/<name>`. */
const LOCAL_GROUP_NAME = /^[A-Za-z][A-Za-z0-9_]*$/
// an addon's name, as the server takes it (it may have dots, never a slash)
const ADDON_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/
// a Material Symbols name
const ICON = /^[a-z0-9_]+$/
const SECTIONS: readonly string[] = ['review', 'plan', 'pipeline', 'other']

const describe = (value: unknown) => (typeof value === 'string' ? `"${value}"` : String(value))

export const isBuiltInSidebarGroup = (id: unknown): id is keyof SidebarGroupMap =>
  (BUILT_IN_SIDEBAR_GROUPS as readonly unknown[]).includes(id)

/**
 * The addon that may declare a group of this id: `planner` for `planner` and `planner/capacity`.
 * Undefined for AYON's groups and for a value that is no group id.
 */
export const sidebarGroupOwner = (id: unknown): string | undefined => {
  if (typeof id !== 'string' || isBuiltInSidebarGroup(id)) return undefined
  const slash = id.indexOf('/')
  const owner = slash < 0 ? id : id.slice(0, slash)
  if (!ADDON_NAME.test(owner)) return undefined
  if (slash >= 0 && !LOCAL_GROUP_NAME.test(id.slice(slash + 1))) return undefined
  return owner
}

const groupProblem = (group: Record<string, unknown>) => {
  const { title, icon, section, order } = group
  if (typeof title !== 'string' || !title.trim()) return 'missing title'
  if (icon !== undefined && (typeof icon !== 'string' || !ICON.test(icon)))
    return `icon ${describe(icon)} is not a Material Symbols name`
  if (section !== undefined && !SECTIONS.includes(section as string))
    return `section ${describe(section)} is none of ${SECTIONS.join(', ')}`
  if (order !== undefined && (typeof order !== 'number' || !Number.isFinite(order)))
    return 'order must be a number'
}

/**
 * The sidebar groups a manifest declares. An addon declares `<addon>` and `<addon>/<name>` with its
 * own name; AYON's groups, another addon's, `<addon>/<addon>`, one already declared and one
 * without a title are skipped, naming both addons where there are two.
 */
export const checkSidebarGroups = (
  addon: AddonInfo,
  manifest: unknown,
  declared: readonly DeclaredSidebarGroup[] = [],
): SidebarGroupCheck => {
  const groups: DeclaredSidebarGroup[] = []
  const skipped: SkippedSidebarGroup[] = []
  const list = (manifest as { sidebarGroups?: unknown } | null)?.sidebarGroups
  if (list === undefined) return { groups, skipped }
  if (!Array.isArray(list)) {
    skipped.push({ addon: addon.name, reason: 'the manifest\'s "sidebarGroups" is not a list' })
    return { groups, skipped }
  }

  const own = addon.name
  for (const item of list) {
    const group = (item || {}) as Record<string, unknown>
    const id = typeof group.id === 'string' ? group.id : undefined
    const skip = (reason: string) => skipped.push({ addon: own, group: id, reason })

    if (isBuiltInSidebarGroup(id)) {
      skip("it is one of AYON's own groups")
      continue
    }
    const owner = sidebarGroupOwner(id)
    if (!id || !owner) {
      skip(
        `invalid id ${describe(
          group.id,
        )}: use "${own}" or "${own}/<name>", <name> a letter, then letters, digits and _`,
      )
      continue
    }
    if (owner !== own) {
      skip(
        `only addon "${owner}" can declare it: groups of addon "${own}" are "${own}" and "${own}/<name>"`,
      )
      continue
    }
    if (id === `${own}/${own}`) {
      skip(`the addon's main group is "${own}"`)
      continue
    }
    const existing = [...declared, ...groups].find((g) => g.id === id)
    if (existing) {
      skip(`addon "${existing.owner.name}" already declares it`)
      continue
    }
    const problem = groupProblem(group)
    if (problem) {
      skip(problem)
      continue
    }
    groups.push({ ...(group as unknown as SidebarGroup), owner: addon })
  }
  return { groups, skipped }
}

/** One line for the console, naming the addon, the group and the reason. */
export const formatSkippedSidebarGroup = ({ addon, group, reason }: SkippedSidebarGroup) =>
  `[addon ${addon}] skipped sidebar group${group ? ` "${group}"` : ''}: ${reason}`

/**
 * Why a page's `group` gives it no place in a group, or undefined when it does: AYON's groups and
 * the declared ones resolve. `addons`: the names of the addons that are here, to say whether the
 * group's addon is missing or doesn't declare it.
 */
export const unresolvedSidebarGroup = (
  group: unknown,
  declared: readonly { id: string }[],
  addons?: readonly string[],
): string | undefined => {
  if (group === undefined || isBuiltInSidebarGroup(group)) return undefined
  if (declared.some((g) => g.id === group)) return undefined
  const owner = sidebarGroupOwner(group)
  if (!owner) {
    return `${describe(
      group,
    )} is not a sidebar group id: use "overview", "schedule", "<addon>" or "<addon>/<name>"`
  }
  return addons && !addons.includes(owner)
    ? `sidebar group "${group}" is addon "${owner}"'s, which isn't here`
    : `addon "${owner}" doesn't declare sidebar group "${group}"`
}
