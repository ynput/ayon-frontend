import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import type { ContextMenuModelItem } from './ContextMenuPopup'

// how long the pointer rests on another item before it takes over from the open sub-menu
const REST_DELAY = 150

type Point = { x: number; y: number }

const distance = ({ x, y }: Point, rect: DOMRect) =>
  Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom))

/**
 * The item under the pointer, whose sub-menu is open. On its way to that sub-menu the pointer can
 * cross other items: they only take over when it rests on them or enters them moving away from the sub-menu.
 */
export const useActiveItem = (listRef: RefObject<HTMLUListElement>) => {
  const [activeItem, setActiveItem] = useState<ContextMenuModelItem | null>(null)
  const lastPoint = useRef<Point | null>(null)
  // the item that takes over when the pointer rests
  const waiting = useRef<{ item: ContextMenuModelItem; timeout: number } | null>(null)

  const cancel = () => {
    window.clearTimeout(waiting.current?.timeout)
    waiting.current = null
  }
  useEffect(() => cancel, [])

  // for the mouse enter and move events of an item, which include those of its sub-menu
  const onPointer = (event: MouseEvent, item: ContextMenuModelItem) => {
    const point = { x: event.clientX, y: event.clientY }
    const last = lastPoint.current
    lastPoint.current = point
    if (item === activeItem || item.disabled) return cancel()

    const submenu = listRef.current?.querySelector('.context-menu-item.active .submenu')
    const rect = submenu?.getBoundingClientRect()
    if (rect && last && distance(point, rect) < distance(last, rect)) {
      cancel()
      const timeout = window.setTimeout(() => {
        waiting.current = null
        setActiveItem(item)
      }, REST_DELAY)
      waiting.current = { item, timeout }
    } else if (waiting.current?.item !== item) {
      cancel()
      setActiveItem(item)
    }
  }

  // a click, Enter or a tap, for an item that only opens its sub-menu
  const open = (item: ContextMenuModelItem) => {
    cancel()
    setActiveItem(item)
  }

  return { activeItem, onPointer, open }
}
