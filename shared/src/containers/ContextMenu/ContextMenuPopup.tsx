// The context menu popup. The model and the ref API (show(event), hide()) are those of primereact's
// ContextMenu, which it replaced; the styles are in ContextMenu.scss. Items are usually templates
// (ContextMenuItem, which hides the menu when clicked); plain items ({ label, icon, command, items,
// disabled }) render as one too.
import './ContextMenu.scss'
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Icon, type IconType } from '@ynput/ayon-react-components'

/** Renders the given items as the sub-menu's list. */
export type RenderSubmenu = (model: ContextMenuModelItem[]) => ReactNode

export interface ContextMenuModelItem {
  label?: string
  icon?: string
  template?: ReactNode
  items?: ContextMenuModelItem[]
  /** a sub-menu that makes its own items, e.g. loads them; it mounts when it opens */
  submenu?: (render: RenderSubmenu) => ReactNode
  separator?: boolean
  disabled?: boolean
  visible?: boolean
  url?: string
  target?: string
  id?: string
  className?: string
  style?: CSSProperties
  command?: (event: { originalEvent: ReactMouseEvent; item: ContextMenuModelItem }) => void
  [key: string]: any
}

export interface ContextMenuPopupProps {
  model?: ContextMenuModelItem[]
  /** where the menu is rendered, document.body by default */
  appendTo?: HTMLElement
  onShow?: (event: any) => void
  onHide?: (event: any) => void
}

export interface ContextMenuPopupHandle {
  show: (event: any) => void
  hide: (event?: any) => void
  getElement: () => HTMLDivElement | null
}

type Point = { pageX: number; pageY: number }

interface SubmenuProps {
  model: ContextMenuModelItem[]
  root?: boolean
  // any number of items: scrolls instead of leaving the window (its items have no sub-menus)
  scrollable?: boolean
  onLeafClick: (event: ReactMouseEvent) => void
}

const Submenu = ({ model, root, scrollable, onLeafClick }: SubmenuProps) => {
  const [activeItem, setActiveItem] = useState<ContextMenuModelItem | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // a sub-menu opens to the right of its item, or to the left when there is no room, and moves
  // up when it would run off the bottom
  useLayoutEffect(() => {
    const list = listRef.current
    const parentItem = list?.parentElement
    if (root || !list || !parentItem) return
    const rect = parentItem.getBoundingClientRect()
    const itemWidth = parentItem.children[0]?.getBoundingClientRect().width ?? 0
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    const bottom = rect.top + list.offsetHeight
    list.style.top = bottom > window.innerHeight ? `${window.innerHeight - bottom}px` : '0px'
    list.style.left =
      rect.left + itemWidth + list.offsetWidth > window.innerWidth - scrollbarWidth
        ? `${-list.offsetWidth}px`
        : `${itemWidth}px`
  }, [root, model])

  const onItemClick = (event: ReactMouseEvent, item: ContextMenuModelItem) => {
    if (item.disabled) {
      event.preventDefault()
      return
    }
    if (!item.url) event.preventDefault()
    item.command?.({ originalEvent: event, item })
    if (!item.items) onLeafClick(event)
  }

  return (
    <ul
      ref={listRef}
      className={clsx('context-menu-list', { submenu: !root, scrollable })}
      role={root ? 'none' : 'menu'}
    >
      {model.map((item, index) => {
        if (item.separator)
          return (
            <li key={`separator_${index}`} className="context-menu-separator" role="separator" />
          )
        if (item.visible === false) return null
        const active = activeItem === item
        const content = item.template ?? (
          <a
            href={item.url || '#'}
            className={clsx('context-menu-link', { disabled: item.disabled })}
            target={item.target}
            onClick={(event) => onItemClick(event, item)}
            role="menuitem"
            aria-haspopup={!!item.items}
            aria-disabled={item.disabled}
          >
            {item.icon && <Icon icon={item.icon as IconType} />}
            {item.label && <span className="context-menu-label">{item.label}</span>}
            {item.items && <Icon icon="chevron_right" className="context-menu-arrow" />}
          </a>
        )
        return (
          <li
            key={`${item.label}_${index}`}
            role="none"
            id={item.id}
            className={clsx('context-menu-item', { active }, item.className)}
            style={item.style}
            onMouseEnter={() => !item.disabled && setActiveItem(item)}
          >
            {content}
            {active && item.items && <Submenu model={item.items} onLeafClick={onLeafClick} />}
            {active &&
              item.submenu?.((items) => (
                <Submenu model={items} scrollable onLeafClick={onLeafClick} />
              ))}
          </li>
        )
      })}
    </ul>
  )
}

export const ContextMenuPopup = memo(
  forwardRef<ContextMenuPopupHandle, ContextMenuPopupProps>(
    ({ model, appendTo, onShow, onHide }, ref) => {
      // the right-click the menu opens at; a new object for each show, so the menu is placed again
      const [point, setPoint] = useState<Point | null>(null)
      // a new key for each show: sub-menus open from a previous show close
      const [showId, setShowId] = useState(0)
      const menuRef = useRef<HTMLDivElement>(null)
      const pointRef = useRef<Point | null>(null)
      const callbacks = useRef({ onShow, onHide })
      callbacks.current = { onShow, onHide }
      const visible = !!point

      const show = useCallback((event: any) => {
        event.stopPropagation?.()
        event.preventDefault?.()
        pointRef.current = { pageX: event.pageX, pageY: event.pageY }
        setPoint(pointRef.current)
        setShowId((id) => id + 1)
        callbacks.current.onShow?.(event)
      }, [])

      const hide = useCallback((event?: any) => {
        // only tell the owner when the menu was open
        if (!pointRef.current) return
        pointRef.current = null
        setPoint(null)
        callbacks.current.onHide?.(event)
      }, [])

      useImperativeHandle(ref, () => ({ show, hide, getElement: () => menuRef.current }), [
        show,
        hide,
      ])

      // at the click, flipped left or up when it would leave the window, and kept inside it
      useLayoutEffect(() => {
        const menu = menuRef.current
        if (!menu || !point) return
        let left = point.pageX + 1
        let top = point.pageY + 1
        const { scrollLeft, scrollTop } = document.body
        if (left + menu.offsetWidth - scrollLeft > window.innerWidth) left -= menu.offsetWidth
        if (top + menu.offsetHeight - scrollTop > window.innerHeight) top -= menu.offsetHeight
        menu.style.left = `${Math.max(left, scrollLeft)}px`
        menu.style.top = `${Math.max(top, scrollTop)}px`
      }, [point])

      // a click outside (not a right-click) or a window resize closes it, but not straight
      // away: the click that ends a macOS ctrl+click must not close it again
      useEffect(() => {
        if (!visible) return
        const onClick = (event: MouseEvent) => {
          const menu = menuRef.current
          if (event.button === 2 || !menu || menu.contains(event.target as Node)) return
          hide(event)
        }
        const onResize = (event: UIEvent) => {
          if (!('ontouchstart' in window)) hide(event)
        }
        const timeout = window.setTimeout(() => {
          document.addEventListener('click', onClick)
          window.addEventListener('resize', onResize)
        }, 250)
        return () => {
          window.clearTimeout(timeout)
          document.removeEventListener('click', onClick)
          window.removeEventListener('resize', onResize)
        }
      }, [visible, hide])

      const onLeafClick = useCallback(
        (event: ReactMouseEvent) => {
          hide(event)
          event.stopPropagation()
        },
        [hide],
      )

      if (!point) return null

      return createPortal(
        <div ref={menuRef} className="context-menu" role="menu">
          <Submenu key={showId} model={model || []} root onLeafClick={onLeafClick} />
        </div>,
        appendTo || document.body,
      )
    },
  ),
)
ContextMenuPopup.displayName = 'ContextMenuPopup'
