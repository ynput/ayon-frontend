import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useContextMenu } from './context/context-menu'
import { MenuStyles } from '../../components/Menu/MenuStyles'
import { afterStartup } from '../../util/afterStartup'

// the menu's code loads after start up, or with the first right-click before that
const loadPopup = () => import('./GlobalContextMenuPopup')
const GlobalContextMenuPopup = lazy(loadPopup)

export const GlobalContextMenu = () => {
  const { ref, clearContextTarget } = useContextMenu()
  const [load, setLoad] = useState(false)
  const pendingEvent = useRef<object | null>(null)
  const [isPending, setIsPending] = useState(false)

  // until the menu is there, the context's ref is a stand-in: a right-click keeps where it was
  // (the event itself is gone by then) and loads the menu, which then opens there
  useEffect(() => {
    if (ref.current) return
    ref.current = {
      show: (event: MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
        const { pageX, pageY, clientX, clientY, currentTarget, target } = event
        pendingEvent.current = {
          pageX,
          pageY,
          clientX,
          clientY,
          currentTarget,
          target,
          preventDefault: () => {},
          stopPropagation: () => {},
        }
        setLoad(true)
        setIsPending(true)
      },
      hide: () => {
        pendingEvent.current = null
        setIsPending(false)
      },
    }
  }, [ref])

  // Escape or a click elsewhere closes the menu, also one that is still to come
  useEffect(() => {
    if (!isPending) return
    const cancel = () => {
      // the menu has loaded and opened in the meantime: it closes itself
      if (pendingEvent.current) {
        pendingEvent.current = null
        clearContextTarget()
      }
      setIsPending(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (pendingEvent.current) event.stopPropagation()
      cancel()
    }
    document.addEventListener('pointerdown', cancel, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', cancel, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
    // clearContextTarget is a new function on every render and only reads a ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPending])

  // a failed download in the background is not shown: a right-click tries again
  useEffect(
    () =>
      afterStartup(() =>
        loadPopup().then(
          () => setLoad(true),
          () => {},
        ),
      ),
    [],
  )

  return (
    <>
      <MenuStyles />
      {load && (
        <Suspense fallback={null}>
          <GlobalContextMenuPopup pendingEvent={pendingEvent} />
        </Suspense>
      )}
    </>
  )
}
