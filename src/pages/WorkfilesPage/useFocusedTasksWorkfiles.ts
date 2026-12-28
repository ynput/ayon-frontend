import { useAppSelector } from '@state/store'
import { useGetWorkfileListQuery } from '@queries/getWorkfiles'

/** The workfiles of the picked tasks. One place for the arguments, so its users share the cache. */
export const useFocusedTasksWorkfiles = () => {
  const projectName = useAppSelector((state) => state.project.name)
  const taskIds = useAppSelector((state) => state.context.focused.tasks)

  return useGetWorkfileListQuery({ projectName, taskIds }, { skip: !taskIds.length })
}
