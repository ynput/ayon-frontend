// Resizable panels, a replacement for primereact's Splitter with the same props, DOM and class
// names (.p-splitter, .p-splitter-panel, .p-splitter-gutter), so existing styles keep working.
// Panel sizes are percentages; a gutter drag moves the border between the two panels around it.
import {
  Children,
  forwardRef,
  Fragment,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type FC,
  type ReactElement,
  type ReactNode,
} from 'react'
import clsx from 'clsx'

export interface SplitterResizeEndEvent {
  originalEvent: MouseEvent | TouchEvent
  sizes: number[]
}

export interface SplitterPanelProps {
  className?: string
  // smallest size in percent
  minSize?: number
  // size in percent, the panels share the space equally by default
  size?: number
  style?: CSSProperties
  children?: ReactNode
}

export interface SplitterProps {
  className?: string
  id?: string
  style?: CSSProperties
  // width (horizontal) or height (vertical) of a gutter in px
  gutterSize?: number
  layout?: 'horizontal' | 'vertical'
  onResizeEnd?: (event: SplitterResizeEndEvent) => void
  // remembers the sizes under this key
  stateKey?: string
  stateStorage?: 'session' | 'local'
  children?: ReactNode
}

export interface SplitterHandle {
  getElement: () => HTMLDivElement | null
}

// Only describes a panel: the Splitter reads its props and renders it.
export const SplitterPanel: FC<SplitterPanelProps> = () => null

type Panel = ReactElement<SplitterPanelProps> | null | undefined | false

const panelProps = (panel: Panel): Partial<SplitterPanelProps> => (panel ? panel.props : {})

type Drag = {
  index: number
  gutter: HTMLElement
  prev: HTMLElement
  next: HTMLElement
  size: number
  start: number
  prevSize: number
  nextSize: number
  prevSizeNew: number
  nextSizeNew: number
}

const contentSize = (el: HTMLElement, horizontal: boolean) => {
  const style = getComputedStyle(el)
  return horizontal
    ? el.offsetWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth)
    : el.offsetHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom) -
        parseFloat(style.borderTopWidth) -
        parseFloat(style.borderBottomWidth)
}

const outerSize = (el: HTMLElement, horizontal: boolean) => {
  const style = getComputedStyle(el)
  return horizontal
    ? el.offsetWidth + parseFloat(style.marginLeft) + parseFloat(style.marginRight)
    : el.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
}

const pointer = (event: MouseEvent | TouchEvent | React.MouseEvent | React.TouchEvent) =>
  'touches' in event ? event.touches[0] : event

const SplitterInner = forwardRef<SplitterHandle, SplitterProps>(
  (
    {
      className,
      id,
      style,
      gutterSize = 4,
      layout = 'horizontal',
      onResizeEnd,
      stateKey,
      stateStorage = 'session',
      children,
    },
    ref,
  ) => {
    const elementRef = useRef<HTMLDivElement>(null)
    const gutterRefs = useRef<Record<number, HTMLDivElement | null>>({})
    const drag = useRef<Drag | null>(null)
    const [panelSizes, setPanelSizes] = useState<number[]>([])
    const horizontal = layout === 'horizontal'

    // like primereact: empty (null) children still count as panels
    const panels: Panel[] = Array.isArray(children) ? (children as Panel[]) : [children as Panel]
    const count = panels.length || 1
    const panelSize = (sizes: number[], index: number) =>
      index in sizes ? sizes[index] : panelProps(panels[index]).size || 100 / count

    const storage = useCallback(
      () => (stateStorage === 'local' ? window.localStorage : window.sessionStorage),
      [stateStorage],
    )

    useImperativeHandle(ref, () => ({ getElement: () => elementRef.current }))

    // a panel holding another splitter lays it out as a flex item
    useEffect(() => {
      for (const child of Array.from(elementRef.current?.children ?? [])) {
        if (child.classList.contains('p-splitter-panel') && child.querySelector('.p-splitter'))
          child.classList.add('p-splitter-panel-nested')
      }
    }, [])

    useEffect(() => {
      if (!stateKey) return
      const saved = storage().getItem(stateKey)
      if (saved) setPanelSizes(JSON.parse(saved))
    }, [stateKey, storage])

    const flexBasis = (size: number) => `calc(${size}% - ${(count - 1) * gutterSize}px)`

    const isValid = (index: number, prevSize: number, nextSize: number) => {
      if (prevSize > 100 || prevSize < 0 || nextSize > 100 || nextSize < 0) return false
      const prevMin = panelProps(panels[index]).minSize
      const nextMin = panelProps(panels[index + 1]).minSize
      if (prevMin && prevMin > prevSize) return false
      if (nextMin && nextMin > nextSize) return false
      return true
    }

    const onMove = (event: MouseEvent | TouchEvent) => {
      const d = drag.current
      if (!d) return
      const { pageX, pageY } = pointer(event)
      const delta = (((horizontal ? pageX : pageY) - d.start) * 100) / d.size
      const prevSize = d.prevSize + delta
      const nextSize = d.nextSize - delta
      if (!isValid(d.index, prevSize, nextSize)) return
      d.prevSizeNew = prevSize
      d.nextSizeNew = nextSize
      d.prev.style.flexBasis = flexBasis(prevSize)
      d.next.style.flexBasis = flexBasis(nextSize)
    }

    const onEnd = (event: MouseEvent | TouchEvent) => {
      const d = drag.current
      if (!d) return
      drag.current = null
      // the sizes when the drag started: nothing else changes them during a drag
      const sizes = panels.map((_, index) => panelSize(panelSizes, index))
      sizes[d.index] = d.prevSizeNew
      sizes[d.index + 1] = d.nextSizeNew
      setPanelSizes(sizes)
      onResizeEnd?.({ originalEvent: event, sizes })
      if (stateKey) storage().setItem(stateKey, JSON.stringify(sizes))
      d.gutter.classList.remove('p-splitter-gutter-resizing')
      elementRef.current?.classList.remove('p-splitter-resizing')
    }

    const onStart = (event: React.MouseEvent | React.TouchEvent, index: number) => {
      const gutter = gutterRefs.current[index]
      const element = elementRef.current
      const prev = gutter?.previousElementSibling as HTMLElement | null
      const next = gutter?.nextElementSibling as HTMLElement | null
      if (!gutter || !element || !prev || !next) return
      const { pageX, pageY } = pointer(event)
      const size = contentSize(element, horizontal)
      const prevSize = (100 * outerSize(prev, horizontal)) / size
      const nextSize = (100 * outerSize(next, horizontal)) / size
      drag.current = {
        index,
        gutter,
        prev,
        next,
        size,
        start: horizontal ? pageX : pageY,
        prevSize,
        nextSize,
        prevSizeNew: prevSize,
        nextSizeNew: nextSize,
      }
      gutter.classList.add('p-splitter-gutter-resizing')
      element.classList.add('p-splitter-resizing')

      const touch = event.type === 'touchstart'
      const moveType = touch ? 'touchmove' : 'mousemove'
      const endType = touch ? 'touchend' : 'mouseup'
      const end = (e: Event) => {
        onEnd(e as MouseEvent | TouchEvent)
        window.removeEventListener(moveType, onMove)
        window.removeEventListener(endType, end)
      }
      window.addEventListener(moveType, onMove, { passive: false })
      window.addEventListener(endType, end)
    }

    return (
      <div
        id={id}
        ref={elementRef}
        style={style}
        className={clsx('p-splitter p-component', `p-splitter-${layout}`, className)}
      >
        {Children.map(children as ReactNode, (child, index) => {
          const panel = child as Panel
          const props = panelProps(panel)
          return (
            <Fragment key={index}>
              <div
                className={clsx('p-splitter-panel', props.className)}
                style={{ ...props.style, flexBasis: flexBasis(panelSize(panelSizes, index)) }}
                role="presentation"
              >
                {props.children}
              </div>
              {index !== panels.length - 1 && (
                <div
                  ref={(el) => {
                    gutterRefs.current[index] = el
                  }}
                  className="p-splitter-gutter"
                  style={horizontal ? { width: gutterSize } : { height: gutterSize }}
                  onMouseDown={(event) => onStart(event, index)}
                  onTouchStart={(event) => onStart(event, index)}
                >
                  <div className="p-splitter-gutter-handle" />
                </div>
              )}
            </Fragment>
          )
        })}
      </div>
    )
  },
)
SplitterInner.displayName = 'Splitter'

export const Splitter = memo(SplitterInner)
