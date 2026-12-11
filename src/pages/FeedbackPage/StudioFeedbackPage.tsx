import { useMemo } from 'react'
import { parseProjectFolderRowId } from '@shared/containers/ProjectsTable'
import { useAppSelector } from '@state/store'
import Feedback from './Feedback'

// the comments of the projects selected in the Home projects list, shared with the Tasks page
const StudioFeedbackPage = () => {
  const selectedProjects: string[] = useAppSelector((state) => state.dashboard.selectedProjects)

  // folder rows are group headers, their ids are not project names
  const projectNames = useMemo(
    () => selectedProjects.filter((id) => !parseProjectFolderRowId(id)),
    [selectedProjects],
  )

  return <Feedback projectNames={projectNames} isStudio />
}

export default StudioFeedbackPage
