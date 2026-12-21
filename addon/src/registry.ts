// The contributions of every loaded addon manifest. A module-level store, so the host, its shared
// components and (standalone) the dev shell all read the same one; React reads it through
// useSyncExternalStore.
import { useSyncExternalStore } from 'react'
import type { AddonInfo, AnyContribution, Contribution } from './contributions'
import { isExposed } from './exposure'
import { checkSidebarGroups, formatSkippedSidebarGroup, unresolvedSidebarGroup } from './sidebarGroups'
import type { DeclaredSidebarGroup, SkippedSidebarGroup } from './sidebarGroups'
import { SLOTS } from './slots'
import type { SlotName } from './slots'
import {
  checkManifest,
  checkSlotDeclarations,
  formatSkipped,
  formatSkippedDeclaration,
  slotNameOwner,
} from './validate'
import type { DeclaredSlot, SkippedContribution, SkippedDeclaration } from './validate'

/** An addon and the default export of its manifest module. */
export interface ManifestEntry {
  addon: AddonInfo
  manifest: unknown
}

interface RegistryState {
  /** what the user sees: contributions their exposure level hides are in `hidden` instead */
  contributions: AnyContribution[]
  /** contributions the user's exposure level hides (`minExposureLevel`, a page's `access`) */
  hidden: AnyContribution[]
  /** the user's UI exposure level; `undefined` until the host knows the user */
  exposureLevel: number | undefined
  skipped: SkippedContribution[]
  addons: AddonInfo[]
  /** the slots addons declared, each with its owner */
  slots: DeclaredSlot[]
  skippedSlots: SkippedDeclaration[]
  /** the sidebar groups addons declared, each with its owner, for pages to join */
  sidebarGroups: DeclaredSidebarGroup[]
  skippedSidebarGroups: SkippedSidebarGroup[]
  /** true until the host has loaded every manifest it knows of */
  isLoading: boolean
  /** Show slots is on: `contributions` ends with each slot's example (`example: true`) */
  examples: boolean
  /** a switch of the slot inspector is on: rendered contributions carry `contributionTags` */
  tagged: boolean
  /** the slot inspector is available: `ContributionView` keeps a wrapper for the tags */
  wrapped: boolean
}

let state: RegistryState = {
  contributions: [],
  hidden: [],
  exposureLevel: undefined,
  skipped: [],
  addons: [],
  slots: [],
  skippedSlots: [],
  sidebarGroups: [],
  skippedSidebarGroups: [],
  isLoading: true,
  examples: false,
  tagged: false,
  wrapped: false,
}
// every manifest registered so far: the registry is computed from all of them, because a change to
// one addon's declarations changes which contributions of the others apply
let manifests: ManifestEntry[] = []
// the contribution built from each manifest item, so re-checking every manifest when another one
// arrives keeps the objects of unchanged contributions (useSlot, ContributionView depend on them)
const built = new WeakMap<object, AnyContribution>()
// the skipped contributions already in the console
let warnedSkipped: SkippedContribution[] = []
// the pages whose sidebar group doesn't resolve, as their lines already in the console
let warnedGroups: string[] = []
const listeners = new Set<() => void>()
// the example builder, loaded when Show slots first turns on
let examples: typeof import('./examples') | undefined
// per-slot snapshots, rebuilt lazily after each change (useSyncExternalStore needs stable values)
let slotSnapshots = new Map<string, { contributions: AnyContribution[]; isLoading: boolean }>()
let hiddenSnapshots = new Map<string, AnyContribution[]>()

const setState = (next: Partial<RegistryState>) => {
  state = { ...state, ...next }
  slotSnapshots = new Map()
  hiddenSnapshots = new Map()
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Calls the listener after every change of the registry (`getRegistry`). */
export const subscribeRegistry = subscribe

const warnNew = <T>(previous: readonly T[], next: readonly T[], format: (item: T) => string) => {
  const known = new Set(previous.map(format))
  next.forEach((item) => {
    const line = format(item)
    if (!known.has(line)) console.warn(line)
  })
}

const isKnownSlot = (slot: string) =>
  Object.prototype.hasOwnProperty.call(SLOTS, slot) || state.slots.some((s) => s.name === slot)

// While manifests load, a contribution to an addon's slot nobody has declared may just have arrived
// first: its warning waits until every manifest is in. A name under AYON's prefixes can't be
// declared later, so that one warns at once.
const warnSkipped = () => {
  const definite = state.skipped.filter(
    ({ slot }) => !state.isLoading || !slot || !slotNameOwner(slot) || isKnownSlot(slot),
  )
  warnNew(warnedSkipped, definite, formatSkipped)
  warnedSkipped = definite
}

const PAGE_SLOTS = ['project.page', 'studio.page']

// A page whose group no addon declares gets an item of its own. Its owner may just not have
// arrived yet, so the warning waits until every manifest is in.
const warnUnresolvedGroups = () => {
  if (state.isLoading) return
  const addons = state.addons.map((addon) => addon.name)
  const lines = [...state.contributions, ...state.hidden].flatMap((page) => {
    if (!PAGE_SLOTS.includes(page.slot) || isExample(page)) return []
    const reason = unresolvedSidebarGroup(page.group, state.sidebarGroups, addons)
    return reason
      ? [`[addon ${page.addon.name}] ${page.slot} "${page.id}": ${reason}: the page gets a sidebar item of its own`]
      : []
  })
  warnNew(warnedGroups, lines, (line) => line)
  warnedGroups = lines
}

const groupKey = (group: DeclaredSidebarGroup) =>
  JSON.stringify([group.id, group.title, group.icon, group.section, group.order, group.owner.name])

// the same groups keep the same list, so what reads them doesn't change for another addon's change
const sameGroups = (a: readonly DeclaredSidebarGroup[], b: readonly DeclaredSidebarGroup[]) =>
  a.length === b.length && a.every((group, index) => groupKey(group) === groupKey(b[index]))

// Two phases, so the result doesn't depend on the order the manifests came in: every declaration
// first, then every contribution against AYON's slots plus the declared ones.
const applyManifests = (next: ManifestEntry[]) => {
  manifests = next
  const slots: DeclaredSlot[] = []
  const skippedSlots: SkippedDeclaration[] = []
  const sidebarGroups: DeclaredSidebarGroup[] = []
  const skippedSidebarGroups: SkippedSidebarGroup[] = []
  for (const { addon, manifest } of next) {
    const result = checkSlotDeclarations(addon, manifest, slots)
    slots.push(...result.slots)
    skippedSlots.push(...result.skipped)
    const groups = checkSidebarGroups(addon, manifest, sidebarGroups)
    sidebarGroups.push(...groups.groups)
    skippedSidebarGroups.push(...groups.skipped)
  }

  const available = { ...SLOTS, ...Object.fromEntries(slots.map((slot) => [slot.name, slot])) }
  const contributions: AnyContribution[] = []
  const hidden: AnyContribution[] = []
  const skipped: SkippedContribution[] = []
  for (const { addon, manifest } of next) {
    const result = checkManifest(addon, manifest, available, built)
    // hidden here, so no surface sees them and none of their code loads
    for (const contribution of result.contributions) {
      ;(isExposed(contribution, state.exposureLevel) ? contributions : hidden).push(contribution)
    }
    skipped.push(...result.skipped)
  }
  // each slot's example after its real contributions: surfaces list a slot's in registry order
  if (state.examples && examples) contributions.push(...examples.buildExamples(slots))

  warnNew(state.skippedSlots, skippedSlots, formatSkippedDeclaration)
  warnNew(state.skippedSidebarGroups, skippedSidebarGroups, formatSkippedSidebarGroup)
  const addons = new Map(next.map(({ addon }) => [addon.name, addon]))
  setState({
    contributions,
    hidden,
    skipped,
    slots,
    skippedSlots,
    sidebarGroups: sameGroups(state.sidebarGroups, sidebarGroups) ? state.sidebarGroups : sidebarGroups,
    skippedSidebarGroups,
    addons: [...addons.values()],
  })
  warnSkipped()
  warnUnresolvedGroups()
}

/**
 * Registers the manifests of several addons at once, replacing what those addons registered
 * before. What the host can't use is skipped with a console warning naming it. The host calls this
 * each time a manifest arrives, with everything loaded so far in a fixed order. Two entries of one
 * addon (two of its remotes expose a manifest): the later one replaces the earlier.
 */
export const registerManifests = (entries: readonly ManifestEntry[]) => {
  const latest = [...new Map(entries.map((entry) => [entry.addon.name, entry])).values()]
  const names = new Set(latest.map(({ addon }) => addon.name))
  applyManifests([...manifests.filter(({ addon }) => !names.has(addon.name)), ...latest])
}

/** Registers one addon's manifest, replacing what that addon registered before. */
export const registerManifest = (addon: AddonInfo, manifest: unknown) => {
  registerManifests([{ addon, manifest }])
  return {
    contributions: state.contributions.filter((c) => c.addon.name === addon.name && !isExample(c)),
    skipped: state.skipped.filter((s) => s.addon === addon.name),
  }
}

/** Removes everything an addon registered. */
export const unregisterAddon = (addonName: string) =>
  applyManifests(manifests.filter(({ addon }) => addon.name !== addonName))

/**
 * The signed-in user's UI exposure level (`uiExposureLevel`, 900 for service users). Until the host
 * sets it, contributions with a `minExposureLevel` (or a page with `access`) are hidden. A hidden
 * contribution is left out of `useContributions` and `getRegistry().contributions`, so none of its
 * code loads.
 */
export const setExposureLevel = (level: number | undefined) => {
  if (state.exposureLevel === level) return
  state = { ...state, exposureLevel: level }
  applyManifests(manifests)
}

/** The host calls this once every manifest it knows of has loaded (or failed). */
export const setManifestsLoading = (isLoading: boolean) => {
  if (state.isLoading === isLoading) return
  setState({ isLoading })
  warnSkipped()
  warnUnresolvedGroups()
}

/**
 * Show slots: adds the example contribution of every slot, AYON's and the declared ones, each
 * owned by its slot's owner (`ayon` for AYON's). Their code loads when this first turns them on.
 */
export const setSlotExamples = (on: boolean) => {
  if (state.examples === on) return
  state = { ...state, examples: on }
  if (!on || examples) {
    applyManifests(manifests)
    return
  }
  import('./examples').then(
    (module) => {
      examples = module
      if (state.examples) applyManifests(manifests)
    },
    (error) => console.error('could not load the slot examples', error),
  )
}

/** Internal, for tests (Node can't load the sources' dynamic imports): the example builder, loaded. */
export const provideExamples = (module: typeof import('./examples')) => {
  examples = module
}

/** Whether a contribution is a slot's example (Show slots), not an addon's. */
export const isExample = (contribution: object) => (contribution as { example?: unknown }).example === true

/** The attributes that tag a rendered contribution for the slot inspector. */
export interface ContributionTags {
  'data-ayon-addon': string
  'data-ayon-slot': string
  'data-ayon-contribution': string
}

/**
 * Tags rendered contributions (`contributionTags`) while the slot inspector needs them; without
 * it, AYON's DOM has none.
 */
export const setContributionTags = (on: boolean) => {
  if (state.tagged !== on) setState({ tagged: on })
}

/** The attributes of an element that shows a contribution, or nothing when tags are off. */
export const contributionTags = (contribution: {
  addon: { name: string }
  slot: string
  key: string
}): ContributionTags | undefined =>
  state.tagged
    ? {
        'data-ayon-addon': contribution.addon.name,
        'data-ayon-slot': contribution.slot,
        'data-ayon-contribution': contribution.key,
      }
    : undefined

const getTagged = () => state.tagged

/**
 * Whether rendered contributions are tagged; re-renders when it changes. For `ContributionView`:
 * a switch is a registry change, so `useContributions` re-renders the host's surfaces anyway.
 */
export const useContributionTagging = () => useSyncExternalStore(subscribe, getTagged, getTagged)

/**
 * Keeps the `display: contents` element `ContributionView` puts the tags on, with or without
 * them, while the slot inspector is available: turning the tags on and off then changes
 * attributes only, and contributions keep their state. Without it, AYON's DOM has no wrappers.
 */
export const setContributionWrappers = (on: boolean) => {
  if (state.wrapped !== on) setState({ wrapped: on })
}

const getWrapped = () => state.wrapped

/** Whether `ContributionView` wraps contributions; re-renders when it changes. */
export const useContributionWrappers = () => useSyncExternalStore(subscribe, getWrapped, getWrapped)

/** Everything registered, for tooling (developer panel, `ayon-addon check`). */
export const getRegistry = (): Readonly<RegistryState> => state

export interface ContributionsResult<S extends SlotName> {
  /** contributions to the slot, in manifest order, addons in load order */
  contributions: Contribution<S>[]
  /** true while the host is still loading manifests: more contributions may come */
  isLoading: boolean
}

/** The contributions to one slot. Not filtered: the surface decides which apply. */
export const getContributions = <S extends SlotName>(slot: S): ContributionsResult<S> => {
  let snapshot = slotSnapshots.get(slot)
  if (!snapshot) {
    snapshot = {
      contributions: state.contributions.filter((c) => c.slot === slot),
      isLoading: state.isLoading,
    }
    slotSnapshots.set(slot, snapshot)
  }
  return snapshot as unknown as ContributionsResult<S>
}

const getHidden = (slot: string) => {
  let snapshot = hiddenSnapshots.get(slot)
  if (!snapshot) {
    snapshot = state.hidden.filter((c) => c.slot === slot)
    hiddenSnapshots.set(slot, snapshot)
  }
  return snapshot
}

/**
 * For the host: the contributions to one slot the user's exposure level hides. Never render them
 * or load their code; a tab AYON always shows for an addon's page (`ownedPages`) hides when its
 * page is here.
 */
export const useHiddenContributions = <S extends SlotName>(slot: S): Contribution<S>[] =>
  useSyncExternalStore(
    subscribe,
    () => getHidden(slot),
    () => getHidden(slot),
  ) as unknown as Contribution<S>[]

/**
 * The contributions to one slot, updated as manifests load.
 *
 * ```ts
 * const { contributions, isLoading } = useContributions('studio.page')
 * ```
 */
export const useContributions = <S extends SlotName>(slot: S): ContributionsResult<S> =>
  useSyncExternalStore(
    subscribe,
    () => getContributions(slot),
    () => getContributions(slot),
  )

const getSidebarGroups = () => state.sidebarGroups

/**
 * The sidebar groups addons declared, for the host's sidebar: a page joins one with its `group`.
 * Changes when an addon that declares groups arrives, also one without pages.
 */
export const useSidebarGroups = (): readonly DeclaredSidebarGroup[] =>
  useSyncExternalStore(subscribe, getSidebarGroups, getSidebarGroups)
