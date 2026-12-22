import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useContextMenu } from './context/context-menu'
import { MenuStyles } from '../../components/Menu/MenuStyles'
import { afterStartup } from '../../util/afterStartup'

// the menu's code (primereact) loads after start up, or with the first right-click before that
const loadPopup = () => import('./GlobalContextMenuPopup')
const GlobalContextMenuPopup = lazy(loadPopup)

export const GlobalContextMenu = () => {
  const { ref } = useContextMenu()
  const [load, setLoad] = useState(false)
  const pendingEvent = useRef<object | null>(null)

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
      },
      hide: () => {
        pendingEvent.current = null
      },
    }
  }, [ref])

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
