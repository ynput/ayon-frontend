// Fills in a shown column for the overview's loaded tasks (see useAttribBackfill)
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit'
import { gqlApi } from '@shared/api/generated'
import type { EditorTaskNode } from '@shared/containers/ProjectTreeTable/types/table'
import { mergeLoadedAttribNames } from '@shared/containers/ProjectTreeTable/utils/attribNames'
import type { AttribValuesById } from '@shared/hooks/useAttribBackfill'
import overviewApi, { type GetGroupedTasksListResult, type GetTasksListResult } from './getOverview'
import { parseAttrib } from './parseJSONField'

type Dispatch = ThunkDispatch<any, any, UnknownAction>

export const loadTaskAttribs = async (
  dispatch: Dispatch,
  projectName: string,
  taskIds: string[],
  names: string[],
): Promise<AttribValuesById> => {
  const result = await dispatch(
    gqlApi.endpoints.GetTasksAttribs.initiate(
      { projectName, taskIds, names, first: taskIds.length },
      { subscribe: false, forceRefetch: true },
    ),
  ).unwrap()
  return new Map(
    result.project.tasks.edges.map(({ node }) => [node.id, parseAttrib(node.attrib)] as const),
  )
}

// patches the tasks in every overview cache that holds them
export const fillTaskAttribs = (
  dispatch: Dispatch,
  state: any,
  { values, ids, names }: { values: AttribValuesById; ids: string[]; names: string[] },
) => {
  const taskIds = new Set(ids)
  const fill = (task: EditorTaskNode) => {
    if (!taskIds.has(task.id)) return
    task.attrib = { ...task.attrib, ...values.get(task.id) }
    task.loadedAttribNames = mergeLoadedAttribNames(task.loadedAttribNames, names)
  }

  const tags = ids.map((id) => ({ type: 'overviewTask' as const, id }))
  for (const { endpointName, originalArgs } of overviewApi.util.selectInvalidatedBy(state, tags)) {
    if (endpointName === 'getOverviewTasksByFolders') {
      dispatch(
        overviewApi.util.updateQueryData(endpointName, originalArgs, (draft: EditorTaskNode[]) => {
          draft.forEach(fill)
        }),
      )
    } else if (endpointName === 'getTasksListInfinite') {
      dispatch(
        overviewApi.util.updateQueryData(endpointName, originalArgs, (draft) => {
          draft.pages.forEach((page: GetTasksListResult) => page.tasks.forEach(fill))
        }),
      )
    } else if (endpointName === 'getGroupedTasksList') {
      dispatch(
        overviewApi.util.updateQueryData(
          endpointName,
          originalArgs,
          (draft: GetGroupedTasksListResult) => {
            draft.tasks.forEach(fill)
          },
        ),
      )
    }
  }
}
