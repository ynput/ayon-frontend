import type { ComponentProps } from 'react'
import { lazyComponent } from '@shared/util/lazyComponent'
import type { ProjectFolderFormDialog as ProjectFolderFormDialogType } from './ProjectFolderFormDialog'

type ProjectFolderFormDialogProps = ComponentProps<typeof ProjectFolderFormDialogType>

const ProjectFolderFormDialogCode = lazyComponent<ProjectFolderFormDialogProps>(() =>
  import('./ProjectFolderFormDialog').then((m) => m.ProjectFolderFormDialog),
)

/** ProjectFolderFormDialog, with code that loads the first time it opens (the icon and colour pickers). */
export const ProjectFolderFormDialog = (props: ProjectFolderFormDialogProps) =>
  props.isOpen ? <ProjectFolderFormDialogCode {...props} /> : null
