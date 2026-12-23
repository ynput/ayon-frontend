import type { ReactNode } from 'react'
import { upperFirst } from 'lodash'
import { confirmDialog, ConfirmDialog, ConfirmDialogOptions } from '../components/ConfirmDialog'
import { toast } from 'react-toastify'
import { getRequestErrorString } from './errorHandling'

export interface ConfirmDeleteOptions extends Omit<ConfirmDialogOptions, 'accept'> {
  label?: string
  message?: ReactNode
  deleteLabel?: string
  accept?: () => Promise<any>
  showToasts?: boolean
  isArchive?: boolean
  onSuccess?: () => void
  onFinish?: () => void
  onError?: (error: any) => void
}

export const confirmDeleteDialog = confirmDialog

export const confirmDelete = ({
  label = '',
  message = 'Are you sure? This cannot be undone',
  deleteLabel,
  accept = async () => {},
  showToasts = true,
  isArchive = false,
  onSuccess,
  onError,
  onFinish,
  ...props
}: ConfirmDeleteOptions): ReturnType<typeof confirmDialog> => {
  deleteLabel = deleteLabel || (isArchive ? 'Archive' : 'Delete')
  const deleteLabelPresent = isArchive ? 'archiving' : 'deleting'
  const deleteLabelPast = isArchive ? 'archived' : 'deleted'

  return confirmDialog({
    header: (props.header as ReactNode) || `${deleteLabel} ${label}`,
    message,
    accept: async () => {
      const toastId = showToasts
        ? toast.loading(`${upperFirst(deleteLabelPresent)} ${label.toLowerCase()}...`, {
            autoClose: false,
          })
        : null
      try {
        await accept()

        showToasts &&
          toastId &&
          toast.update(toastId, {
            render: `${label} ${deleteLabelPast}`,
            type: 'success',
            autoClose: 5000,
            isLoading: false,
          })

        onSuccess && onSuccess()
      } catch (error: any) {
        // a string is already the full message
        const errorMessage =
          typeof error === 'string'
            ? error
            : [`Error ${deleteLabelPresent} ${label}`.trim(), getRequestErrorString(error)]
                .filter(Boolean)
                .join(': ')

        showToasts &&
          toastId &&
          toast.update(toastId, {
            render: errorMessage,
            type: 'error',
            autoClose: 5000,
            isLoading: false,
          })

        onError && onError(error)
      } finally {
        onFinish && onFinish()
      }
    },
    reject: () => {},
    acceptLabel: upperFirst(deleteLabel),
    rejectLabel: 'Cancel',
    acceptClassName: 'button-danger',
    style: { minWidth: 400, maxWidth: 600 },
    ...props,
  })
}

export { ConfirmDialog }
