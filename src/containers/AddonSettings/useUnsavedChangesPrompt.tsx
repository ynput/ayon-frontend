// Asks before leaving a page with unsaved changes (the settings editor, the attribute library):
// closing or reloading the browser tab (the browser's own prompt) and following a link to another
// page of AYON. The host's router is declarative, without useBlocker, so links are caught on their
// click; a page change made in code (navigate) is not caught.
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { confirmDialog } from '@shared/components/ConfirmDialog'

/** the page a click on a link leaves to, or null when the click stays on this page */
const leavingTo = (event: MouseEvent) => {
  // a new tab or window, or a click something else handled
  if (event.defaultPrevented || event.button !== 0) return null
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return null
  if (link.target && link.target !== '_self') return null
  const url = new URL(link.href, window.location.href)
  if (url.origin !== window.location.origin || url.pathname === window.location.pathname)
    return null
  return url.pathname + url.search + url.hash
}

/** `onStay` runs when the user chooses to stay, e.g. to show the changes */
export const useUnsavedChangesPrompt = (
  hasChanges: boolean,
  onStay?: () => void,
  message = 'The settings have unsaved changes. Leave the page and lose them?',
) => {
  const navigate = useNavigate()
  const latest = useRef({ hasChanges, onStay, message, navigate })
  latest.current = { hasChanges, onStay, message, navigate }

  // after "Leave" this page stays on screen until the next one has loaded: its changes are given up,
  // so another click must not ask again
  const isLeaving = useRef(false)
  const { pathname } = useLocation()
  useEffect(() => {
    isLeaving.current = false
  }, [pathname])

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!latest.current.hasChanges || isLeaving.current) return
      event.preventDefault()
      // browsers that show the prompt only for a return value
      event.returnValue = ''
    }
    // in the capture phase, before the router's link handles the click
    const onClick = (event: MouseEvent) => {
      if (!latest.current.hasChanges || isLeaving.current) return
      const to = leavingTo(event)
      if (!to) return
      event.preventDefault()
      event.stopPropagation()
      confirmDialog({
        header: 'Unsaved changes',
        message: <p>{latest.current.message}</p>,
        acceptLabel: 'Leave',
        rejectLabel: 'Stay',
        accept: () => {
          isLeaving.current = true
          latest.current.navigate(to)
        },
        reject: () => latest.current.onStay?.(),
      })
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [])
}
