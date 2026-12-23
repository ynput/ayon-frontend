import { KeyboardEvent, useEffect, useRef, useSyncExternalStore } from 'react'
import clsx from 'clsx'
import { Button, Dialog, Icon } from '@ynput/ayon-react-components'
import { getConfirmDialog, hideConfirmDialog, subscribeConfirmDialog } from './confirmDialogStore'
import * as Styled from './ConfirmDialog.styled'

/** Mount once: shows what confirmDialog() opens. */
export const ConfirmDialog = () => {
  const open = useSyncExternalStore(subscribeConfirmDialog, getConfirmDialog)
  const acceptRef = useRef<HTMLButtonElement>(null)
  const rejectRef = useRef<HTMLButtonElement>(null)

  const defaultFocus = open?.options.defaultFocus
  useEffect(() => {
    if (!open) return
    ;(defaultFocus === 'reject' ? rejectRef : acceptRef).current?.focus()
  }, [open, defaultFocus])

  if (!open) return null
  const {
    header,
    message,
    icon,
    accept,
    reject,
    acceptLabel = 'Yes',
    rejectLabel = 'No',
    acceptClassName,
    rejectClassName,
    className,
    style,
    footer,
  } = open.options

  const onAccept = () => {
    accept?.()
    hideConfirmDialog('accept')
  }
  const onReject = () => {
    reject?.()
    hideConfirmDialog('reject')
  }
  // like primereact's: Tab goes round inside the dialog, never to the page behind it
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      // also like primereact's: it closes only this dialog, not the details panel behind it
      e.stopPropagation()
      return hideConfirmDialog('cancel')
    }
    if (e.key !== 'Tab') return
    const dialog = e.currentTarget
    const fields = dialog.querySelectorAll<HTMLElement>('button, input, a[href]')
    const [first, last] = [fields[0], fields[fields.length - 1]]
    // the dialog itself takes focus too, before its close button
    if (document.activeElement !== (e.shiftKey ? dialog : last)) return
    e.preventDefault()
    ;(e.shiftKey ? last : first)?.focus()
  }
  const isDanger = /danger/.test(acceptClassName ?? '')
  // primereact's icon classes don't exist here: show its warning as ours
  const iconName = icon?.startsWith('pi ') ? 'warning' : icon

  return (
    <Dialog
      key={open.id}
      isOpen
      header={header}
      size="sm"
      className={clsx('confirm-dialog', className)}
      style={style}
      onClose={() => hideConfirmDialog('cancel')}
      // like primereact's: a click beside the dialog does not answer it
      enableBackdropClose={false}
      // and leaves the focus in it, so Escape and Enter still work
      pt={{
        backdrop: { onMouseDown: (e) => e.target === e.currentTarget && e.preventDefault() },
      }}
      onKeyDown={onKeyDown}
      footer={
        footer ?? (
          <Styled.Footer>
            <Button
              ref={rejectRef}
              variant="text"
              label={rejectLabel}
              className={rejectClassName}
              onClick={onReject}
            />
            <Button
              ref={acceptRef}
              variant={isDanger ? 'danger' : 'filled'}
              label={acceptLabel}
              className={acceptClassName}
              onClick={onAccept}
            />
          </Styled.Footer>
        )
      }
    >
      {/* no body without a message or icon, like "Restart Server?" */}
      {(message || iconName) && (
        <Styled.Message>
          {iconName && <Icon icon={iconName} />}
          {typeof message === 'string' ? <span>{message}</span> : message}
        </Styled.Message>
      )}
    </Dialog>
  )
}
