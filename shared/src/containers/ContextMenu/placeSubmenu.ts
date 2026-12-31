type Size = { width: number; height: number }

/**
 * Where a sub-menu goes, from the top left of its item: right of the item, else left of it, moved
 * up when it would run off the bottom. In a window too narrow for either (the browser extension) it
 * overlaps the menu, below or above the item: not under the pointer, but next to it.
 */
export const placeSubmenu = (
  item: { left: number; top: number } & Size,
  list: Size,
  view: Size,
): { left: number; top: number } => {
  // the furthest a list can go without leaving the window
  const maxTop = Math.max(0, view.height - list.height)
  const beside = Math.min(item.top, maxTop) - item.top

  if (item.left + item.width + list.width <= view.width) return { left: item.width, top: beside }
  if (item.left - list.width >= 0) return { left: -list.width, top: beside }

  const left = Math.max(0, view.width - list.width) - item.left
  if (item.top + item.height <= maxTop) return { left, top: item.height }
  if (item.top - list.height >= 0) return { left, top: -list.height }
  return { left, top: beside }
}
