import { useAppSelector } from '@state/store'
import { useGetTasksQuery } from '@queries/getTasks'

/** The tasks of the picked folders. One place for the arguments, so its users share the cache. */
const useFocusedFoldersTasks = () => {
  const projectName = useAppSelector((state) => state.project.name)
  const folderIds = useAppSelector((state) => state.context.focused.folders)
  const userName = useAppSelector((state) => state.user.name)

  return useGetTasksQuery({ projectName, folderIds, userName }, { skip: !folderIds.length })
}

export default useFocusedFoldersTasks
