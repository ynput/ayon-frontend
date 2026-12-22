import { FC, PointerEvent, ReactNode, useRef } from 'react'
import { createPortal } from 'react-dom'
import styled, { keyframes } from 'styled-components'

// the page behind stays usable: only the panel takes pointer events
const Layer = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  pointer-events: none;
`

const slideIn = keyframes`
  from {
    transform: translate3d(100%, 0, 0);
  }
`

// the panel is the whole window: no title bar or padding, the panel has its own close button
const Panel = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  width: 480px;
  height: min(720px, 90vh);
  max-height: 90%;
  margin: 0.75rem;
  pointer-events: auto;
  background: var(--md-sys-color-surface-overlay);
  border: solid 1px var(--md-sys-color-outline-variant);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 0 1px 1px light-dark(var(--md-sys-color-outline-variant), #000),
    0 11px 15px -7px #0003, 0 24px 38px 3px #00000024, 0 9px 46px 8px #0000001f;
  animation: ${slideIn} 0.3s ease-out;
`

// an invisible strip along the top edge to drag the panel by
const DragHandle = styled.div`
  position: absolute;
  inset: 0 0 auto 0;
  height: 8px;
  cursor: move;
  z-index: 1;
  touch-action: none;
`

const Content = styled.div`
  flex: 1;
  height: 100%;
  overflow: hidden;
`

export interface PiPFallbackPanelProps {
  children: ReactNode
}

// A floating panel for the picture-in-picture content where the browser has no document
// picture-in-picture. It stays inside the window while it is dragged.
export const PiPFallbackPanel: FC<PiPFallbackPanelProps> = ({ children }) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const panel = panelRef.current
    if (!panel || event.button !== 0) return
    event.preventDefault()
    // the pointer stays with the handle, even over the panel's iframe
    event.currentTarget.setPointerCapture(event.pointerId)
    const rect = panel.getBoundingClientRect()
    dragRef.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
    // from here on the panel is placed by its position, not by the layer
    panel.style.position = 'fixed'
    panel.style.margin = '0'
    panel.style.left = `${rect.left}px`
    panel.style.top = `${rect.top}px`
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const panel = panelRef.current
    const drag = dragRef.current
    if (!panel || !drag) return
    const maxLeft = window.innerWidth - panel.offsetWidth
    const maxTop = window.innerHeight - panel.offsetHeight
    const left = Math.min(Math.max(drag.left + event.clientX - drag.x, 0), Math.max(maxLeft, 0))
    const top = Math.min(Math.max(drag.top + event.clientY - drag.y, 0), Math.max(maxTop, 0))
    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return createPortal(
    <Layer>
      <Panel ref={panelRef} role="dialog" data-testid="pip-fallback-panel">
        <DragHandle
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          data-testid="pip-fallback-drag"
        />
        <Content>{children}</Content>
      </Panel>
    </Layer>,
    document.body,
  )
}
