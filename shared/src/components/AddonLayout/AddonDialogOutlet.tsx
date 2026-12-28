// The one place an addon's `dialog` piece opens (addonDialogStore), mounted once next to the
// routes and in the dev shell. The dialog gets the app's providers; when the slot's context names a
// project it also gets that project's, as the details panel does. It closes when the page changes.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'
import type { Contribution, SlotMap, SlotName } from '@ynput/ayon-addon'
import { ProjectContextProvider, useOptionalProjectContext } from '@shared/context'
import { AddonDialog } from './AddonDialog'
import { closeAddonDialog, getOpenAddonDialog, subscribeAddonDialog } from './addonDialogStore'

/** `withProject: false`: no project provider (the dev shell's preview, which answers from a fixture). */
export const AddonDialogOutlet = ({ withProject = true }: { withProject?: boolean }) => {
  const dialog = useSyncExternalStore(subscribeAddonDialog, getOpenAddonDialog)
  const project = useOptionalProjectContext()

  // another page closes it
  const { pathname } = useLocation()
  const pathnameRef = useRef(pathname)
  useEffect(() => {
    if (pathnameRef.current === pathname) return
    pathnameRef.current = pathname
    closeAddonDialog()
  }, [pathname])

  if (!dialog) return null
  const projectName = dialog.context.projectName
  const content = (
    <AddonDialog
      key={dialog.id}
      contribution={dialog.contribution as unknown as Contribution<SlotName>}
      context={dialog.context as SlotMap[SlotName]['context'] & { close: () => void }}
      title={dialog.title}
    />
  )
  return withProject &&
    typeof projectName === 'string' &&
    projectName &&
    project?.projectName !== projectName ? (
    <ProjectContextProvider projectName={projectName}>{content}</ProjectContextProvider>
  ) : (
    content
  )
}
