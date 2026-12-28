import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ElementType,
  type RefObject,
} from 'react'
import * as Styled from './Tooltip.styled'
import { ShortcutTag } from '@ynput/ayon-react-components'

// outside the app's error boundary: a failed download (e.g. after an update) shows the plain text
const TooltipMarkdown = lazy(() =>
  import('./TooltipMarkdown').catch(() => ({
    default: ({ children }: { children: string }) => <>{children}</>,
  })),
)

interface Position {
  x: number
  y: number
}

interface Tooltip {
  id: string
  tooltip: string
  shortcut: string
  // center top of the element the tooltip is for
  target: Position & { right: number; middle: number; bottom: number }
  // where the tooltip is shown, once it has been measured
  pos?: Position
  hide: boolean
  as: ElementType | 'markdown'
  clickable: boolean
  position?: string
  shortcutPosition?: string
}

type Timeout = ReturnType<typeof setTimeout>

const getTooltipId = (tooltip?: string, shortcut?: string, id?: string) => {
  return [tooltip, shortcut, id].join(' ').replace(/\s+/g, '_')
}

const useTooltip = () => {
  const tooltipRef = useRef<HTMLDivElement>(null)
  const [tooltip, setTooltip] = useState<Tooltip | null>(null)
  const targetElementRef = useRef<HTMLElement | null>(null)
  const [hasOverflow, setHasOverflow] = useState(false)

  // callback ref to detect overflow when tooltip inner mounts/updates
  const tooltipInnerRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) {
        setHasOverflow(false)
        return
      }

      // check if content overflows
      const checkOverflow = () => {
        // check the node itself
        if (node.scrollWidth > node.clientWidth) {
          return true
        }

        // check all children
        const children = node.querySelectorAll('*')
        for (const child of children) {
          if (child.scrollWidth > child.clientWidth) {
            return true
          }
        }

        return false
      }

      const overflow = checkOverflow()
      setHasOverflow(overflow)
    },
    [tooltip?.tooltip],
  )

  const getTooltipPos = (
    target: Tooltip['target'] | undefined,
    ref: RefObject<HTMLElement>,
    position?: string,
  ) => {
    if (!target || !ref.current) return
    const tooltipRect = ref.current?.getBoundingClientRect()
    const tooltipWidth = tooltipRect.width
    const tooltipHeight = tooltipRect.height

    // beside the target, centred on it (the sidebar's items), kept inside the window
    if (position === 'right' && target.right + 6 + tooltipWidth <= window.innerWidth) {
      // the widget's bottom padding is the gap for a tooltip above: not part of the box
      const top = target.middle - (tooltipHeight - 4) / 2
      return {
        x: target.right + 6,
        y: Math.max(4, Math.min(top, window.innerHeight - tooltipHeight - 4)),
      }
    }

    // set tooltip left position
    const tooltipLeft = target.x - tooltipWidth / 2
    // set tooltip top position based on position parameter
    let tooltipTop
    if (position === 'bottom') {
      tooltipTop = target.y + 35
    } else {
      tooltipTop = target.y - tooltipHeight
      // no room above (the top bar's buttons): below the target instead
      if (tooltipTop < 0) tooltipTop = target.bottom + 4
    }

    // make sure tooltip is not outside of viewport
    if (tooltipLeft < 0) {
      // if tooltip is outside left side of viewport, move it to the right
      return { x: 4, y: tooltipTop }
    } else if (window.innerWidth < tooltipLeft + tooltipWidth) {
      // if tooltip is outside right side of viewport, move it to the left
      return { x: window.innerWidth - tooltipWidth - 4, y: tooltipTop }
    }

    return { x: tooltipLeft, y: tooltipTop }
  }

  const [timeoutId, setTimeoutId] = useState<Timeout | null>(null)
  const [isActive, setIsActive] = useState(false)
  const defaultDelay = 900
  const [delay, setDelay] = useState(defaultDelay)

  // when tooltip changes, update tooltip position using target position
  useEffect(() => {
    if (!tooltip) {
      // if tooltipPos is set, reset it
      if (timeoutId && !tooltip) {
        clearTimeout(timeoutId)
      }
      return
    }

    const id = getTooltipId(tooltip?.tooltip, tooltip?.shortcut, tooltip?.id)

    // new tooltip is set, but it's ref hasn't updated yet
    if (id !== tooltipRef.current?.id) return

    const newTooltipPos = getTooltipPos(tooltip?.target, tooltipRef, tooltip?.position)

    if (isActive && tooltip.pos?.x === newTooltipPos?.x && tooltip.pos?.y === newTooltipPos?.y)
      return
    // update state
    if (timeoutId) clearTimeout(timeoutId)

    if (isActive) {
      setTooltip((t) => {
        if (!t) return t
        if (tooltip?.id !== t.id) return { ...t, pos: newTooltipPos, hide: true }
        return { ...t, pos: newTooltipPos, hide: false }
      })
      setTimeoutId(null)
    } else {
      setTimeoutId(
        setTimeout(() => {
          // the element dropped its tooltip while it waited (a sidebar folder that opened): none
          const element = targetElementRef.current
          if (element && !element.dataset.tooltip && !element.dataset.shortcut) return
          setIsActive(true)
          setTooltip((t) => t && { ...t, pos: newTooltipPos, hide: false })
        }, delay),
      )
    }
  }, [tooltip, setTooltip, delay])

  // once tooltip has been null for 300ms, set noTimeOut to false
  const [activeTimeoutId, setActiveTimeoutId] = useState<Timeout | null>(null)
  useEffect(() => {
    if (!tooltip && isActive) {
      setActiveTimeoutId(setTimeout(() => setIsActive(false), 200))
    } else
      return () => {
        if (activeTimeoutId) clearTimeout(activeTimeoutId)
      }
  }, [tooltip, isActive])

  // a press closes the tooltip, and the pressed element's tooltip stays closed until the pointer
  // leaves it, so it does not cover the menu or context menu the press opened
  const pressedTargetRef = useRef<Element | null>(null)
  useEffect(() => {
    const handlePress = (e: MouseEvent) => {
      const pressed = e.target instanceof Element ? e.target : null
      // clickable tooltips hold links
      if (pressed?.closest('.tooltip')) return
      pressedTargetRef.current = pressed?.closest('[data-tooltip], [data-shortcut]') || null
      setTooltip(null)
    }
    window.addEventListener('pointerdown', handlePress, true)
    // also covers the keyboard context menu key
    window.addEventListener('contextmenu', handlePress, true)
    return () => {
      window.removeEventListener('pointerdown', handlePress, true)
      window.removeEventListener('contextmenu', handlePress, true)
    }
  }, [])

  const handleMouse = useCallback(
    (e: MouseEvent) => {
      const hovered = e.target as Element
      const target = hovered.closest<HTMLElement>('[data-tooltip], [data-shortcut]')

      // if we are hovering over the tooltip, don't do anything
      if (hovered.closest('.tooltip')) return

      if (pressedTargetRef.current) {
        if (target === pressedTargetRef.current) return
        pressedTargetRef.current = null
      }

      if (!target) {
        setTooltip(null)
        // clear timeout if one
        if (timeoutId) clearTimeout(timeoutId)

        return
      }

      const tooltipData = target?.dataset?.tooltip
      const shortcutData = target?.dataset?.shortcut
      const delayData = target?.dataset?.tooltipDelay
      const tooltipPosition = target?.dataset?.tooltipPosition
      const shortcutPosition = target?.dataset?.shortcutPosition
      // what to render as tooltip (pre, div, markdown, etc.)
      const asData = target?.dataset?.tooltipAs as Tooltip['as'] | undefined
      // check if data-tooltip attribute exists
      if (!tooltipData && !shortcutData) {
        setTooltip(null)
        return
      }

      const id = getTooltipId(tooltipData, shortcutData, target.id)

      // don't rerender if tooltip is already set to same value
      if (tooltip?.id === id) return

      targetElementRef.current = target
      // find center top position of target element
      const targetRect = target.getBoundingClientRect()

      let targetCenter
      // target top will also be tooltip bottom
      const targetTop = targetRect.top

      if (tooltipPosition === 'mouse') {
        // used in settings editor. Align horizontally with mouse,
        // because field is wide and centering causes tooltip to be
        // positioned weirdly
        targetCenter = e.clientX
      } else {
        // target center will also be tooltip left
        targetCenter = targetRect.left + targetRect.width / 2
      }

      // can the user click the tooltip
      const clickableData = target?.dataset?.tooltipClickable
      let clickable = clickableData === 'true'
      // if markdown and clickable is not set, set clickable to true
      if (asData === 'markdown' && (clickableData === undefined || clickable === true))
        clickable = true

      // also its edges, for a tooltip beside it or below it
      const newTargetPos = {
        x: targetCenter,
        y: targetTop,
        bottom: targetRect.bottom,
        right: targetRect.right,
        middle: targetRect.top + targetRect.height / 2,
      }
      const newTooltip: Tooltip = {
        tooltip: tooltipData ?? '',
        shortcut: shortcutData ?? '',
        target: newTargetPos,
        id,
        hide: false,
        as: asData || 'div',
        clickable: clickable,
        position: tooltipPosition,
        shortcutPosition,
      }

      if (delayData) {
        const parsedDelay = parseInt(delayData)
        if (!isNaN(parsedDelay) && parsedDelay !== defaultDelay) {
          setDelay(parsedDelay)
        } else {
          setDelay(defaultDelay) // replace defaultDelay with your default value
        }
      } else if (delay !== defaultDelay) {
        setDelay(defaultDelay) // replace defaultDelay with your default value
      }

      setTooltip(newTooltip)
    },
    [setTooltip, tooltip, isActive, delay],
  )

  const hideTooltip = !tooltip?.pos || tooltip?.hide

  const tooltipComponent = useMemo(
    () => (
      <Styled.TooltipWidget
        ref={tooltipRef}
        id={getTooltipId(tooltip?.tooltip, tooltip?.shortcut, tooltip?.id)}
        className={tooltip?.tooltip ? 'tooltip' : 'tooltip hidden'}
        style={{
          display: tooltip ? 'flex' : 'none',
          visibility: hideTooltip ? 'hidden' : 'visible',
          opacity: hideTooltip ? 0 : 1,
          left: tooltip?.pos?.x || 0,
          top: tooltip?.pos?.y || 0,
          pointerEvents: tooltip?.clickable ? 'auto' : 'none',
        }}
      >
        <Styled.TooltipInner
          ref={tooltipInnerRef}
          as={tooltip?.as === 'markdown' ? 'div' : tooltip?.as}
          $hasOverflow={hasOverflow}
        >
          {tooltip?.shortcut && tooltip?.shortcutPosition === 'before' && (
            <ShortcutTag>{tooltip?.shortcut}</ShortcutTag>
          )}

          {tooltip?.as === 'markdown' ? (
            <Suspense fallback={tooltip?.tooltip}>
              <TooltipMarkdown>{tooltip?.tooltip}</TooltipMarkdown>
            </Suspense>
          ) : (
            tooltip?.tooltip
          )}

          {tooltip?.shortcut && tooltip?.shortcutPosition !== 'before' && (
            <ShortcutTag>{tooltip?.shortcut}</ShortcutTag>
          )}
        </Styled.TooltipInner>
      </Styled.TooltipWidget>
    ),
    [tooltip, hideTooltip, hasOverflow, tooltipInnerRef],
  )

  return [handleMouse, tooltipComponent] as const
}

export default useTooltip
