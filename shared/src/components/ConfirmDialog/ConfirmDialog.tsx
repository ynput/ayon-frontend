import { useEffect, useRef, useSyncExternalStore } from 'react'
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
  const isDanger = /danger/.test(acceptClassName ?? '')
  // primereact's icon classes don't exist here: show its warning as ours
  const iconName = icon?.startsWith('pi ') ? 'warning' : icon

  return (
    <Dialog
      key={open.id}
      isOpen
      header={header}
      size="sm"
      className={clsx('p-confirm-dialog', className)}
      style={style}
      onClose={() => hideConfirmDialog('cancel')}
      // like primereact's: a click beside the dialog does not answer it
      enableBackdropClose={false}
      footer={
        footer ?? (
          <Styled.Footer>
            <Button
              ref={rejectRef}
              variant="text"
              label={rejectLabel}
              className={clsx('p-confirm-dialog-reject', rejectClassName)}
              onClick={onReject}
            />
            <Button
              ref={acceptRef}
              variant={isDanger ? 'danger' : 'filled'}
              label={acceptLabel}
              className={clsx('p-confirm-dialog-accept', acceptClassName)}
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
