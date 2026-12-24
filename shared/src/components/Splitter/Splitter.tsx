// Resizable panels. The props are those of primereact's Splitter, which it replaced. Panel sizes are
// percentages; a gutter drag moves the border between the two panels around it. Style the parts
// from outside with .splitter, .splitter-panel and .splitter-gutter.
import {
  Children,
  forwardRef,
  Fragment,
  memo,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FC,
  type ReactElement,
  type ReactNode,
} from 'react'
import clsx from 'clsx'
import * as Styled from './Splitter.styled'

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
    const savedSizes = (): number[] | undefined => {
      const saved = stateKey && storage().getItem(stateKey)
      try {
        return saved ? JSON.parse(saved) : undefined
      } catch {
        return undefined
      }
    }

    // read before the first paint: with the default sizes first, the panels jump on every page
    const [panelSizes, setPanelSizes] = useState<number[]>(() => savedSizes() ?? [])
    const loadedKey = useRef(stateKey)
    useLayoutEffect(() => {
      if (loadedKey.current === stateKey) return
      loadedKey.current = stateKey
      const saved = savedSizes()
      if (saved) setPanelSizes(saved)
    }, [stateKey])

    useImperativeHandle(ref, () => ({ getElement: () => elementRef.current }))

    // a panel holding another splitter lays it out as a flex item
    useLayoutEffect(() => {
      for (const child of Array.from(elementRef.current?.children ?? [])) {
        if (child.classList.contains('splitter-panel') && child.querySelector('.splitter'))
          child.classList.add('nested')
      }
    }, [])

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
      d.gutter.classList.remove('resizing')
      elementRef.current?.classList.remove('resizing')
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
      gutter.classList.add('resizing')
      element.classList.add('resizing')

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
      <Styled.Splitter
        id={id}
        ref={elementRef}
        style={style}
        className={clsx('splitter', layout, className)}
      >
        {Children.map(children as ReactNode, (child, index) => {
          const panel = child as Panel
          const props = panelProps(panel)
          return (
            <Fragment key={index}>
              <Styled.Panel
                className={clsx('splitter-panel', props.className)}
                style={{ ...props.style, flexBasis: flexBasis(panelSize(panelSizes, index)) }}
                role="presentation"
              >
                {props.children}
              </Styled.Panel>
              {index !== panels.length - 1 && (
                <Styled.Gutter
                  ref={(el: HTMLDivElement | null) => {
                    gutterRefs.current[index] = el
                  }}
                  className={clsx('splitter-gutter', { collapsed: !gutterSize })}
                  style={horizontal ? { width: gutterSize } : { height: gutterSize }}
                  onMouseDown={(event) => onStart(event, index)}
                  onTouchStart={(event) => onStart(event, index)}
                >
                  <div className="splitter-gutter-handle" />
                </Styled.Gutter>
              )}
            </Fragment>
          )
        })}
      </Styled.Splitter>
    )
  },
)
SplitterInner.displayName = 'Splitter'

export const Splitter = memo(SplitterInner)
