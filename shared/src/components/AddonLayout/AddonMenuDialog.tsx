// The dialog of an addon menu item with a `dialog` piece (entityMenuItem, detailsPanel.menuItem,
// slicer.menuItem). One for the whole app, mounted next to the routes, because the menu that
// opened it, and often its panel or row, are gone once it is open. Outside the project page it
// brings the item's project, as the details panel does.
import { useSyncExternalStore } from 'react'
import { runContribution } from '@ynput/ayon-addon'
import type { AnyContribution, Contribution, SlotMap } from '@ynput/ayon-addon'
import { ProjectContextProvider, useOptionalProjectContext } from '@shared/context'
import { AddonDialog } from './AddonDialog'

type MenuItemSlot = 'entityMenuItem' | 'detailsPanel.menuItem' | 'slicer.menuItem'

interface OpenMenuDialog {
  contribution: Contribution<MenuItemSlot>
  context: SlotMap[MenuItemSlot]['context'] & { close: () => void }
}

let openDialog: OpenMenuDialog | null = null
const listeners = new Set<() => void>()
const setOpenDialog = (dialog: OpenMenuDialog | null) => {
  openDialog = dialog
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const getOpenDialog = () => openDialog

/** A click on an addon menu item: opens its `dialog`, or calls its `run`. */
export const activateMenuItem = <S extends MenuItemSlot>(
  item: Contribution<S>,
  context: SlotMap[S]['context'],
) => {
  if (!(item as unknown as AnyContribution).dialog) {
    runContribution(item, context)
    return
  }
  const dialog: OpenMenuDialog = {
    contribution: item as unknown as Contribution<MenuItemSlot>,
    context: {
      ...context,
      close: () => {
        if (openDialog === dialog) setOpenDialog(null)
      },
    },
  }
  setOpenDialog(dialog)
}

export const AddonMenuDialog = () => {
  const dialog = useSyncExternalStore(subscribe, getOpenDialog)
  const project = useOptionalProjectContext()
  if (!dialog) return null
  const { projectName } = dialog.context
  const content = (
    <AddonDialog
      key={dialog.contribution.key}
      contribution={dialog.contribution}
      context={dialog.context}
    />
  )
  return projectName && project?.projectName !== projectName ? (
    <ProjectContextProvider projectName={projectName}>{content}</ProjectContextProvider>
  ) : (
    content
  )
}
