import { Dialog } from '@ynput/ayon-react-components'
import { useAppDispatch, useAppSelector } from '@state/store'
import { closeViewer } from '@state/viewer'
import { useEffect } from 'react'
import { useRef } from 'react'
import styled from 'styled-components'
import { isHTMLElement, lazyComponent } from '@shared/util'
import { useDetailsPanelContext } from '@shared/context'

// the viewer (player, details panel, feed) loads when it first opens
const Viewer = lazyComponent(() => import('./Viewer').then((m) => m.default))

const StyledDialog = styled(Dialog)`
  /* dnd overlay must offset this 32px by 16px */
  width: calc(100% - 32px);
  height: calc(99% - 32px);
  max-height: unset;
  max-width: unset;

  .body {
    overflow: hidden;
    padding: var(--padding-s);
  }
  &:focus-visible {
    outline: none;
  }
  /* The open animation would keep its last frame (scale: 1) afterwards, which makes the dialog
     the containing block of fixed elements inside it, e.g. the annotation brush cursor. */
  && {
    animation-fill-mode: backwards;
  }
  /* hide header and footer */
  .header,
  .footer {
    display: none;
  }
`

const ViewerDialog = () => {
  const { closeSlideOut, slideOut: slideOut } = useDetailsPanelContext()

  const dispatch = useAppDispatch()
  // check if dialog is open or not
  const productId = useAppSelector((state) => state.viewer.productId)
  const taskId = useAppSelector((state) => state.viewer.taskId)
  const folderId = useAppSelector((state) => state.viewer.folderId)
  // a comparison has only its two versions
  const compare = useAppSelector((state) => state.viewer.compare)
  const tooMany = useAppSelector((state) => !!state.viewer.tooManyTargets)
  const projectName = useAppSelector((state) => state.viewer.projectName)
  const fullscreen = useAppSelector((state) => state.viewer.fullscreen)
  const dialogRef = useRef<HTMLDivElement>(null)
  const isOpen = Boolean((productId || taskId || folderId || compare || tooMany) && projectName)

  const openerRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (isOpen) {
      openerRef.current = document.activeElement as HTMLElement | null
      dialogRef.current?.focus()
      return
    }
    const opener = openerRef.current
    openerRef.current = null
    // only hand focus back when the dialog was still holding it
    if (opener && document.activeElement === document.body && document.contains(opener)) {
      opener.focus()
    }
  }, [isOpen])

  const handleClose = () => {
    // close the dialog
    dispatch(closeViewer())
  }

  // when pressing escape key, close the dialog
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      // check viewer is actually open, if not, do nothing
      if (!productId && !taskId && !folderId && !compare && !tooMany) return

      // Check if e.target is an HTMLElement before accessing tagName or isContentEditable
      if (isHTMLElement(e.target)) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
        if (e.target.isContentEditable) return
        if (e.target.closest('.block-shortcuts')) return
      }

      if (e.key === 'Escape' && !fullscreen) {
        // prevent the event from propagating to the parent, which would close the details panel
        e.stopPropagation()
        // first check if slideOut is open
        if (slideOut?.entityId) {
          closeSlideOut()
        } else {
          // close the dialog
          handleClose()
        }
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [productId, taskId, folderId, compare, tooMany, fullscreen, slideOut?.entityId])

  if (!isOpen) {
    return null
  }

  return (
    <>
      <StyledDialog
        ref={dialogRef}
        isOpen
        tabIndex={-1}
        hideCancelButton
        size="full"
        onClose={() => {}}
        id="viewer-dialog"
      >
        <Viewer onClose={handleClose} />
      </StyledDialog>
    </>
  )
}

export default ViewerDialog
