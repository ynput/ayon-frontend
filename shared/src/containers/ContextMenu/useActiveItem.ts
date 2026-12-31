import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import type { ContextMenuModelItem } from './ContextMenuPopup'
import { isHeadingFor } from './isHeadingFor'

// how long the pointer rests on another item before it takes over from the open sub-menu
const REST_DELAY = 150
// the direction of the pointer is that of its last moves: a single one is a pixel or two
const TRAIL_MS = 100
// moves shorter than this are a hand that is not quite still
const MIN_MOVE = 3

/**
 * The item under the pointer, whose sub-menu is open. On its way to that sub-menu the pointer can
 * cross other items: they only take over when it rests on them. When it goes anywhere else, the item
 * under it takes over at once.
 */
export const useActiveItem = (listRef: RefObject<HTMLUListElement>) => {
  const [activeItem, setActiveItem] = useState<ContextMenuModelItem | null>(null)
  const trail = useRef<{ x: number; y: number; time: number }[]>([])
  // the item that takes over when the pointer rests
  const waiting = useRef<{ item: ContextMenuModelItem; timeout: number } | null>(null)

  const cancel = () => {
    window.clearTimeout(waiting.current?.timeout)
    waiting.current = null
  }
  useEffect(() => cancel, [])

  // for the mouse enter and move events of an item, which include those of its sub-menu
  const onPointer = (event: MouseEvent, item: ContextMenuModelItem) => {
    const point = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    const points = trail.current
    points.push(point)
    while (points.length > 2 && points[0].time < point.time - TRAIL_MS) points.shift()
    if (item === activeItem || item.disabled) return cancel()

    const isWaiting = waiting.current?.item === item
    const [from] = points
    if (isWaiting && Math.hypot(point.x - from.x, point.y - from.y) < MIN_MOVE) return

    const submenu = listRef.current?.querySelector('.context-menu-item.active .submenu')
    cancel()
    if (submenu && isHeadingFor(from, point, submenu.getBoundingClientRect())) {
      const timeout = window.setTimeout(() => {
        waiting.current = null
        setActiveItem(item)
      }, REST_DELAY)
      waiting.current = { item, timeout }
    } else setActiveItem(item)
  }

  // a click, Enter or a tap, for an item that only opens its sub-menu
  const open = (item: ContextMenuModelItem) => {
    cancel()
    setActiveItem(item)
  }

  return { activeItem, onPointer, open }
}
