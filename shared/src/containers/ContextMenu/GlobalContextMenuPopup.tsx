import { MutableRefObject, useEffect, useState } from 'react'
import { ContextMenu } from 'primereact-context/contextmenu'
import { useContextMenu } from './context/context-menu'

export interface GlobalContextMenuPopupProps {
  /** a right-click that came before this loaded: shown as soon as it mounts */
  pendingEvent: MutableRefObject<object | null>
}

// The menu itself (primereact), loaded by GlobalContextMenu after start up or on the first right-click.
const GlobalContextMenuPopup = ({ pendingEvent }: GlobalContextMenuPopupProps) => {
  const { model, ref, isContextOpen, setIsContextOpen, clearContextTarget } = useContextMenu()
  const [appendTo, setAppendTo] = useState<HTMLElement | undefined>()

  useEffect(() => {
    const updateFullscreenTarget = () => {
      const fullscreenElement = document.fullscreenElement
      setAppendTo(fullscreenElement instanceof HTMLElement ? fullscreenElement : undefined)
    }
    const onFullscreenChange = () => {
      updateFullscreenTarget()
      ref.current?.hide()
    }

    updateFullscreenTarget()
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [ref])

  // the menu doesn't close on Escape by itself
  useEffect(() => {
    if (!isContextOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      ref.current?.hide()
    }
    // capture, so tables and dialogs underneath don't also act on this Escape
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [isContextOpen, ref])

  // the menu's own ref replaced GlobalContextMenu's stand-in: show what was asked meanwhile.
  // A tick later, because primereact places the menu only when it opens after its first render.
  useEffect(() => {
    const timeout = setTimeout(() => {
      const event = pendingEvent.current
      pendingEvent.current = null
      if (event) ref.current?.show(event)
    })
    return () => clearTimeout(timeout)
  }, [ref, pendingEvent])

  return (
    <ContextMenu
      model={model}
      ref={ref}
      appendTo={appendTo}
      onShow={() => setIsContextOpen(true)}
      onHide={() => {
        setIsContextOpen(false)
        clearContextTarget()
      }}
    />
  )
}

export default GlobalContextMenuPopup
