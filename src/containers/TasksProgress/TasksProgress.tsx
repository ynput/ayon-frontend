import { FC, useMemo, useState, useRef } from 'react'
import { ProgressTask, useGetTasksProgressQuery } from '@queries/tasksProgress/getTasksProgress'
import { $Any } from '@types'
import { useSelector } from 'react-redux'
import {
  formatTaskProgressForTable,
  getStatusChangeOperations,
  getAssigneesChangeOperations,
  resolveShiftSelect,
  getPriorityChangeOperations,
  getPlaceholderMessage,
  resolveSelectedFolders,
} from './helpers'
import { useRootFolders } from './hooks'
// shared
import {
  refreshActiveAndPurgeOthers,
  useGetUsersAssigneeQuery,
  useUpdateEntitiesMutation,
} from '@shared/api'
import type { FolderType, Status, TaskType, EnumItem } from '@shared/api'
import {
  EmptyPlaceholder,
  EmptyPlaceholderFlexWrapper,
  FilterFieldType,
  SyncButton,
} from '@shared/components'
import { createFilterFromSlicer, useTaskProgressViewSettings } from '@shared/containers'
import { TaskFieldChange, TasksProgressTable } from './components'
// state
import { setFocusedTasks } from '@state/context'
import { useAppDispatch } from '@state/store'
import { toast } from 'react-toastify'
import { Button, Section, ShortcutTag, Spacer, Toolbar } from '@ynput/ayon-react-components'
import Shortcuts from '@containers/Shortcuts'
import useTableOpenViewer from '@pages/ProjectOverviewPage/hooks/useTableOpenViewer'
import './styles.scss'
import SearchFilterWrapper from '@components/SearchFilter/SearchFilterWrapper'
import formatFilterAttributesData from './helpers/formatFilterAttributesData'
import formatFilterTagsData from './helpers/formatFilterTagsData'
import formatFilterAssigneesData from './helpers/formatFilterAssigneesData'
import { selectProgress } from '@state/progress'
import { useSlicerContext } from '@shared/containers/Slicer'
import formatSearchQueryFilters from './helpers/formatSearchQueryFilters'
import { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { clientFilterToQueryFilter } from '@shared/containers/ProjectTreeTable/utils'
import { useProjectFoldersContext, type OnSyncDataCallback } from '@shared/context'

// what to search by
const searchFilterTypes: FilterFieldType[] = [
  'attributes',
  'taskType',
  'status',
  'assignees',
  'tags',
]

export type Operation = {
  id: string
  projectName: string
  data: { [key: string]: any }
  meta: { folderId: string }
}

interface TasksProgressProps {
  taskStatuses?: Status[]
  folderStatuses?: Status[]
  taskTypes?: TaskType[]
  folderTypes?: FolderType[]
  priorities?: EnumItem[]
  projectName: string
}

const TasksProgress: FC<TasksProgressProps> = ({
  taskStatuses = [],
  folderStatuses = [],
  taskTypes = [],
  folderTypes = [],
  priorities = [],
  projectName,
}) => {
  const dispatch = useAppDispatch()
  const tableRef = useRef<any>(null)

  // FILTERS
  //
  //
  const { filters: queryFilters, onUpdateFilters: setQueryFilters } = useTaskProgressViewSettings()

  // filter out by slice
  const { rowSelection, sliceType, pinnedSlice } = useSlicerContext()

  const sliceFilter = createFilterFromSlicer({
    slice: { rowSelection, sliceType },
    attribFields: [],
  })

  const handleFiltersChange = (value: QueryFilter) => {
    setQueryFilters(value)
  }

  // Convert slice filter to QueryFilter for processing
  const sliceQueryFilter: QueryFilter | null = useMemo(() => {
    if (!sliceFilter) return null
    return clientFilterToQueryFilter([sliceFilter])
  }, [sliceFilter])

  // build the graphql query filters based on the search filters and slice selection
  const queryFiltersForGraphQL = useMemo(
    () => formatSearchQueryFilters(queryFilters, sliceQueryFilter),
    [queryFilters, sliceQueryFilter],
  )

  //
  //
  // FILTERS

  // should rows be expanded (unless in collapsedRows)
  const [expandAll, setExpandAll] = useState(false)
  // explicitly expanded rows even when allExpanded is false
  const [expandedRows, setExpandedRows] = useState<string[]>([])
  // explicitly collapsed rows even when allExpanded is true
  const [collapsedRows, setCollapsedRows] = useState<string[]>([])

  // hide parent folder child rows
  const [collapsedParents, setCollapsedParents] = useState<string[]>([])

  const selectedTasks = useSelector((state: $Any) => state.context.focused.tasks) as string[]
  const [activeTask, setActiveTask] = useState<string | null>(null)
  //   GET PROJECT ASSIGNEES
  const { data: users = [] } = useGetUsersAssigneeQuery({ projectName }, { skip: !projectName })

  // when the slice type is not hierarchy we need to get the root folders
  const rootFolderIds = useRootFolders()
  const { getFolderIdsWithoutChildren, refetch: refetchFolders } = useProjectFoldersContext()

  const folderIdsToFetch = useMemo(() => {
    const selectedFolderIds = resolveSelectedFolders(
      rowSelection,
      pinnedSlice?.rowSelection,
      rootFolderIds,
      sliceType,
    )
    return getFolderIdsWithoutChildren(selectedFolderIds)
  }, [
    rowSelection,
    pinnedSlice?.rowSelection,
    rootFolderIds,
    sliceType,
    getFolderIdsWithoutChildren,
  ])

  const tasksProgressArgs = {
    projectName,
    folderIds: folderIdsToFetch,
    assignees: queryFiltersForGraphQL.assignees,
    assigneesAny: queryFiltersForGraphQL.assigneesAny,
    tags: queryFiltersForGraphQL.tags,
    tagsAny: queryFiltersForGraphQL.tagsAny,
    taskTypes: queryFiltersForGraphQL.taskTypes,
    statuses: queryFiltersForGraphQL.statuses,
    attributes: queryFiltersForGraphQL.attributes,
  }

  // VVV MAIN QUERY VVV
  //
  //
  // GET TASKS PROGRESS FOR FOLDERS
  const {
    data: foldersTasksData = [],
    isFetching: isFetchingTasks,
    error,
  } = useGetTasksProgressQuery(tasksProgressArgs, {
    skip: !folderIdsToFetch.length || !projectName,
  })

  const handleSync: OnSyncDataCallback = async (updates = []) => {
    if (!projectName) return

    const isFullSync = updates.length === 0
    const hasFolderUpdates =
      isFullSync || updates.some((update) => update.topic.startsWith('entity.folder.'))
    const syncTasks = folderIdsToFetch.length
      ? dispatch(refreshActiveAndPurgeOthers('GetTasksProgress', tasksProgressArgs)).unwrap()
      : undefined
    const syncFolders = hasFolderUpdates ? refetchFolders() : undefined

    await Promise.all([syncTasks, syncFolders])
  }
  //
  //
  // ^^^ MAIN QUERY ^^^

  // create a map of all tasks
  const allTasksMap = useMemo(() => {
    const map = new Map<string, ProgressTask>()
    foldersTasksData.forEach((folder) => {
      folder.tasks.forEach((task) => {
        map.set(task.id, task)
      })
    })
    return map
  }, [foldersTasksData])

  // array of all selected tasks
  const selectedTasksData = useMemo(
    () => selectedTasks.flatMap((taskId) => allTasksMap.get(taskId) || []),
    [selectedTasks, allTasksMap],
  )

  // unique array of all assignees of selected tasks
  const selectedAssignees = useMemo(() => {
    const assignees = new Set<string>()
    selectedTasksData.forEach((task) => {
      task.assignees.forEach((assignee) => assignees.add(assignee))
    })
    return Array.from(assignees)
  }, [selectedTasksData])

  // FILTERS DATA vvv
  //
  //
  // format attributes data for the search filter (show value suggestions)
  const filterAttributesData = useMemo(
    () => formatFilterAttributesData(foldersTasksData),
    [foldersTasksData],
  )

  // format tags data for the search filter
  const filterTagsData = useMemo(() => formatFilterTagsData(foldersTasksData), [foldersTasksData])

  // format tags data for the search filter
  const filterAssigneesData = useMemo(
    () => formatFilterAssigneesData(foldersTasksData),
    [foldersTasksData],
  )

  //
  //
  // FILTERS DATA ^^^

  const tableData = useMemo(
    () =>
      formatTaskProgressForTable(foldersTasksData, collapsedParents, {
        folderTypes,
        taskStatuses,
        folderStatuses,
      }),
    [foldersTasksData, collapsedParents, taskStatuses, folderStatuses],
  )

  const [updateEntities] = useUpdateEntitiesMutation()

  const handleUpdateEntities = async (operations: Operation[]) => {
    try {
      await updateEntities({ operations, entityType: 'task' })
    } catch (error) {
      console.error(error)
      toast.error('Failed to update task status')
    }
  }

  const handleTaskFieldChange: TaskFieldChange = (_taskId, key, added, removed) => {
    // filter out allTasksMap to only include tasks that are selected
    let operations: Operation[] = []
    switch (key) {
      case 'status':
        operations = getStatusChangeOperations(selectedTasksData, projectName, added[0])
        break
      case 'assignee':
        operations = getAssigneesChangeOperations(selectedTasksData, projectName, added, removed)
        break
      case 'priority':
        operations = getPriorityChangeOperations(selectedTasksData, projectName, added[0])
        break
      default:
        break
    }

    handleUpdateEntities(operations)
  }

  const handleTaskSelect = (id: string, meta: boolean, shift: boolean) => {
    const newIds = []

    if (shift) {
      // get correct index of the selected task
      const tableEl = tableRef.current?.getTable()

      if (!tableEl) return

      const taskIds = resolveShiftSelect(id, tableEl)
      // update main context focused tasks

      dispatch(setFocusedTasks({ ids: taskIds }))
      // update progress state focused tasks (used for the details panel)
      dispatch(selectProgress({ ids: taskIds, type: 'task' }))
      return
    }

    let newActiveId: string | null = id
    if (!meta) {
      // single select
      newIds.push(id)
    } else if (selectedTasks.includes(id)) {
      // remove the task from the selected tasks
      newIds.push(...selectedTasks.filter((taskId) => taskId !== id))
      // change active task to the last selected task else to null
      newActiveId = newIds[newIds.length - 1] || null
    } else {
      // add the task to the selected tasks
      newIds.push(...selectedTasks, id)
    }

    setActiveTask(newActiveId)

    // update main context focused tasks
    dispatch(setFocusedTasks({ ids: newIds }))
    // update progress state focused tasks (used for the details panel)
    dispatch(selectProgress({ ids: newIds, type: 'task' }))
  }

  const handleExpandToggle = (folderId: string) => {
    // check current state of the folderId
    const isExpanded =
      (expandedRows.includes(folderId) || expandAll) && !collapsedRows.includes(folderId)
    // update the expanded rows by either adding or removing the folderId
    const newExpandedRows = [...expandedRows]
    const newCollapsedRows = [...collapsedRows]

    if (isExpanded) {
      // remove from expanded rows
      newExpandedRows.splice(newExpandedRows.indexOf(folderId), 1)
      // add to collapsed rows
      newCollapsedRows.push(folderId)
    } else {
      // add to expanded rows
      newExpandedRows.push(folderId)
      // remove from collapsed rows
      newCollapsedRows.splice(newCollapsedRows.indexOf(folderId), 1)
    }

    setExpandedRows(newExpandedRows)
    setCollapsedRows(newCollapsedRows)

    if (!expandedRows.length && expandAll) {
      const allTasksLength = tableData.filter((row) => !row.__isParent).length
      if (allTasksLength === newCollapsedRows.length) {
        setExpandAll(false)
      }
    }
  }

  const viewerIsOpen = useSelector((state: $Any) => state.viewer.isOpen)
  const openPlayer = useTableOpenViewer({ projectName })
  const openInViewer = ({
    taskIds = [],
    folderId,
    quickView,
  }: {
    taskIds?: string[]
    folderId?: string
    quickView?: boolean
  }) => {
    if (viewerIsOpen || (!taskIds.length && !folderId)) return
    openPlayer(
      {
        taskId: taskIds[0],
        folderId,
        timelineTargets: taskIds.length > 1 ? taskIds.map((taskId) => ({ taskId })) : undefined,
      },
      { quickView },
    )
  }

  const handleExpandAllToggle = () => {
    // reset all collapsed and expanded rows
    setCollapsedRows([])
    setExpandedRows([])
    // set expand all to the opposite of the current state
    setExpandAll(!expandAll)
  }

  const handleCollapseToggle = (id: string) => {
    // update the collapsed rows by either adding or removing the folderId
    setCollapsedParents((prev) => {
      if (prev.includes(id)) {
        return prev.filter((folderId) => folderId !== id)
      }
      return [...prev, id]
    })
  }

  const shortcuts = [
    {
      key: 'E',
      action: handleExpandAllToggle,
    },
  ]

  return (
    <>
      {/* @ts-ignore */}
      <Shortcuts shortcuts={shortcuts} deps={[expandedRows]} />
      <Section style={{ height: '100%' }} direction="column">
        <Toolbar>
          <SearchFilterWrapper
            queryFilters={queryFilters}
            onChange={handleFiltersChange}
            filterTypes={searchFilterTypes}
            projectNames={[projectName]}
            scope="task"
            data={{
              tags: filterTagsData,
              attributes: filterAttributesData,
              assignees: filterAssigneesData,
            }}
            disabledFilters={sliceType ? [sliceType] : []}
          />
          <Spacer />
          <SyncButton
            topics={['entity.task', 'entity.folder']}
            onSync={handleSync}
            disabled={!projectName}
          />
          <Button
            onClick={handleExpandAllToggle}
            icon={expandAll ? 'collapse_all' : 'expand_all'}
            style={{ minWidth: 220, justifyContent: 'flex-start' }}
            selected={expandAll}
          >
            {`${expandAll ? 'Collapse' : 'Expand'} all rows`}
            <ShortcutTag style={{ marginLeft: 'auto' }}>Shift + E</ShortcutTag>
          </Button>
        </Toolbar>
        {folderIdsToFetch.length ? (
          tableData.length || isFetchingTasks ? (
            <TasksProgressTable
              tableRef={tableRef}
              tableData={tableData}
              projectName={projectName}
              isLoading={isFetchingTasks}
              activeTask={activeTask}
              selectedAssignees={selectedAssignees}
              taskStatuses={taskStatuses} // task status icons etc.
              folderStatuses={folderStatuses} // folder status icons etc.
              taskTypes={taskTypes} // for tasks icon etc.
              priorities={priorities} // for priority icons and colors
              users={users}
              onChange={handleTaskFieldChange}
              onSelection={handleTaskSelect}
              allExpanded={expandAll}
              expandedRows={expandedRows}
              collapsedRows={collapsedRows}
              onExpandRow={handleExpandToggle}
              onOpenViewer={openInViewer}
              collapsedParents={collapsedParents}
              onCollapseRow={handleCollapseToggle}
            />
          ) : (
            <EmptyPlaceholderFlexWrapper>
              <EmptyPlaceholder message={getPlaceholderMessage(sliceType)} icon="folder_open" />
            </EmptyPlaceholderFlexWrapper>
          )
        ) : (
          <EmptyPlaceholderFlexWrapper>
            <EmptyPlaceholder
              message="Select a folder to see its tasks"
              icon="folder_open"
              error={error}
            />
          </EmptyPlaceholderFlexWrapper>
        )}
      </Section>
    </>
  )
}

export default TasksProgress
