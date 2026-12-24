import type { CSSProperties, ReactNode } from 'react'

// confirmDialog() as primereact/confirmdialog had it (the options AYON and addons use), opened in
// the one <ConfirmDialog /> the app mounts. Addons get this module under the name
// 'primereact/confirmdialog' (src/remote/hostSharedModules.ts).

export type ConfirmDialogHideResult = 'accept' | 'reject' | 'cancel'

export interface ConfirmDialogOptions {
  header?: ReactNode
  message?: ReactNode
  /** a Material Symbols icon name shown next to the message */
  icon?: string
  accept?: () => void
  reject?: () => void
  /** after accept or reject, or 'cancel' when closed with the close button, Escape or backdrop */
  onHide?: (result: ConfirmDialogHideResult) => void
  acceptLabel?: string
  rejectLabel?: string
  acceptClassName?: string
  rejectClassName?: string
  className?: string
  style?: CSSProperties
  /** replaces the accept and reject buttons */
  footer?: ReactNode
  /** which button has focus when it opens, the accept button by default */
  defaultFocus?: 'accept' | 'reject'
  [key: string]: unknown
}

export type ConfirmDialogProps = ConfirmDialogOptions

export interface ConfirmDialogReturn {
  show: (options?: ConfirmDialogOptions) => void
  hide: (result?: ConfirmDialogHideResult) => void
  update: (options?: ConfirmDialogOptions) => void
}

export interface OpenConfirmDialog {
  /** a new one for every open, so the same options opened again start fresh */
  id: number
  options: ConfirmDialogOptions
}

let current: OpenConfirmDialog | null = null
let lastId = 0
const listeners = new Set<() => void>()
const set = (next: OpenConfirmDialog | null) => {
  current = next
  listeners.forEach((listener) => listener())
}

export const subscribeConfirmDialog = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getConfirmDialog = () => current

/** closes the open dialog and tells its onHide why */
export const hideConfirmDialog = (result: ConfirmDialogHideResult = 'cancel') => {
  const open = current
  if (!open) return
  set(null)
  open.options.onHide?.(result)
}

export const confirmDialog = (options: ConfirmDialogOptions = {}): ConfirmDialogReturn => {
  let id = 0
  const show = (more?: ConfirmDialogOptions) => {
    id = ++lastId
    set({ id, options: { ...options, ...more } })
  }
  show()
  return {
    show,
    hide: (result) => {
      if (current?.id === id) hideConfirmDialog(result)
    },
    update: (more) => {
      if (current?.id === id) set({ id, options: { ...current.options, ...more } })
    },
  }
}
