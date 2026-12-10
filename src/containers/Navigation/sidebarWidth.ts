// The sidebar's width is the user's (review, 2026-12-03): dragging the gap between the sidebar and
// the page sets it, from icons only to room for long names, and this browser remembers it. It
// isn't part of a layout. Below the narrowest width with names the sidebar shows icons only, their
// names in tooltips.

/** AYON's width, until the user sets another */
export const SIDEBAR_WIDTH = 72
/** icons only: each item its icon */
export const ICONS_ONLY_WIDTH = 48
/** the narrowest width that shows the items' names */
export const LABELS_MIN_WIDTH = 64
/** the widest: room for long names */
export const SIDEBAR_MAX_WIDTH = 120
/** a key press moves the edge this far */
const KEY_STEP = 8

const STORAGE_KEY = 'nav-sidebar-width'

/**
 * The width a drag leaves: icons only when it ends nearer that than the narrowest width with
 * names, else a width with names, up to the widest.
 */
export const snapSidebarWidth = (width: number): number =>
  width < (ICONS_ONLY_WIDTH + LABELS_MIN_WIDTH) / 2
    ? ICONS_ONLY_WIDTH
    : Math.min(SIDEBAR_MAX_WIDTH, Math.max(LABELS_MIN_WIDTH, Math.round(width)))

/** The width after an arrow key: a step, and between icons only and names in one press. */
export const stepSidebarWidth = (width: number, direction: 1 | -1): number => {
  if (direction < 0 && width <= LABELS_MIN_WIDTH) return ICONS_ONLY_WIDTH
  if (direction > 0 && width < LABELS_MIN_WIDTH) return LABELS_MIN_WIDTH
  return snapSidebarWidth(width + direction * KEY_STEP)
}

export const isIconsOnly = (width: number): boolean => width < LABELS_MIN_WIDTH

/**
 * How long the pointer rests on a sidebar entry before its tooltip shows (ms): icons only, the
 * tooltip is its name, so almost at once (review, 2026-12-07); with names, AYON's usual delay.
 */
export const sidebarTooltipDelay = (iconsOnly: boolean): number | undefined =>
  iconsOnly ? 100 : undefined

/** The width this browser remembers, else AYON's. */
export const readSidebarWidth = (): number => {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY))
    return stored > 0 ? snapSidebarWidth(stored) : SIDEBAR_WIDTH
  } catch {
    return SIDEBAR_WIDTH
  }
}

/** Remembers the width; AYON's own is forgotten, so a later change of it applies. */
export const keepSidebarWidth = (width: number): void => {
  try {
    if (width === SIDEBAR_WIDTH) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, String(width))
  } catch {
    // not kept: the next load starts at AYON's width
  }
}
