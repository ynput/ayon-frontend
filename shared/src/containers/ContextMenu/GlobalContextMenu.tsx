import { useEffect, useState } from 'react'
import { ContextMenu } from 'primereact-context/contextmenu'
import { useContextMenu } from './context/context-menu'
import { MenuStyles } from '../../components/Menu/MenuStyles'

export const GlobalContextMenu = () => {
  const { model, ref, isContextOpen, setIsContextOpen, clearContextTarget } = useContextMenu()
  const [appendTo, setAppendTo] = useState<HTMLElement | undefined>()

  useEffect(() => {
    const updateFullscreenTarget = () => {
      const fullscreenElement = document.fullscreenElement
      setAppendTo(fullscreenElement instanceof HTMLElement ? fullscreenElement : undefined)
      ref.current?.hide()
    }

    updateFullscreenTarget()
    document.addEventListener('fullscreenchange', updateFullscreenTarget)
    return () => document.removeEventListener('fullscreenchange', updateFullscreenTarget)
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

  return (
    <>
      <MenuStyles />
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
    </>
  )
}
