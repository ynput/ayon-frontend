// The open addon dialog, for AddonDialogOutlet: the one place an addon's `dialog` piece opens,
// for every slot that has one (header and toolbar items, menu items, column menu items, table
// shortcuts). What opened it (a menu, a header cell, a row) is often gone once it is open.
import { useSyncExternalStore } from 'react'
import { runContribution } from '@ynput/ayon-addon'
import type { AnyContribution, Contribution, SlotMap, SlotName } from '@ynput/ayon-addon'

export interface OpenAddonDialog {
  /** a new one for every open, so the same item opened again starts fresh */
  id: number
  contribution: AnyContribution
  context: Record<string, unknown> & { close: () => void }
  title?: string
}

let openDialog: OpenAddonDialog | null = null
let lastId = 0
const listeners = new Set<() => void>()
const setOpenDialog = (dialog: OpenAddonDialog | null) => {
  openDialog = dialog
  listeners.forEach((listener) => listener())
}
export const subscribeAddonDialog = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const getOpenAddonDialog = () => openDialog

export interface OpenAddonDialogOptions {
  /** the header's title; the description's `dialogTitle` or label when not set */
  title?: string
}

/**
 * Opens a contribution's `dialog` with the slot's context (which gets `close`), in place of the
 * one open. The context is what the item had when it opened.
 */
export const openAddonDialog = <S extends SlotName>(
  contribution: Contribution<S>,
  context: SlotMap[S]['context'],
  { title }: OpenAddonDialogOptions = {},
) => {
  const id = ++lastId
  setOpenDialog({
    id,
    contribution: contribution as unknown as AnyContribution,
    context: {
      ...(context as Record<string, unknown>),
      // closes only this one, not a dialog opened after it
      close: () => {
        if (openDialog?.id === id) setOpenDialog(null)
      },
    },
    title,
  })
}

export const closeAddonDialog = () => setOpenDialog(null)

/** A click on an item that runs code or opens a dialog: opens its `dialog`, or calls its `run`. */
export const activateContribution = <S extends SlotName>(
  contribution: Contribution<S>,
  context: SlotMap[S]['context'],
) => {
  if ((contribution as unknown as AnyContribution).dialog) openAddonDialog(contribution, context)
  else runContribution(contribution, context)
}

/** Whether an addon dialog is open: any, or the contribution's. */
export const useAddonDialogOpen = (contribution?: AnyContribution) =>
  useSyncExternalStore(subscribeAddonDialog, () =>
    contribution
      ? openDialog?.contribution.key === contribution.key &&
        openDialog.contribution.slot === contribution.slot
      : !!openDialog,
  )
