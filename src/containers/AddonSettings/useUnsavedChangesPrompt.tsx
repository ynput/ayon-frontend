// Asks before leaving a page with unsaved changes (the settings editor, the attribute library):
// closing or reloading the browser tab (the browser's own prompt) and following a link to another
// page of AYON. The host's router is declarative, without useBlocker, so links are caught on their
// click; a page change made in code (navigate) is not caught.
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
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

interface UnsavedChangesPromptOptions {
  /**
   * drops the changes when the user chooses to leave: this page stays on screen until the next one
   * has loaded, and must not ask again or still have them when the user comes back before that
   */
  onLeave: () => void
  /** runs when the user chooses to stay, e.g. to show the changes */
  onStay?: () => void
  message?: string
}

export const useUnsavedChangesPrompt = (
  hasChanges: boolean,
  {
    onLeave,
    onStay,
    message = 'The settings have unsaved changes. Leave the page and lose them?',
  }: UnsavedChangesPromptOptions,
) => {
  const navigate = useNavigate()
  const latest = useRef({ hasChanges, onLeave, onStay, message, navigate })
  latest.current = { hasChanges, onLeave, onStay, message, navigate }

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!latest.current.hasChanges) return
      event.preventDefault()
      // browsers that show the prompt only for a return value
      event.returnValue = ''
    }
    // in the capture phase, before the router's link handles the click
    const onClick = (event: MouseEvent) => {
      if (!latest.current.hasChanges) return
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
          latest.current.onLeave()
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
