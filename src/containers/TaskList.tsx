import { useState, useMemo, useEffect, useRef, type CSSProperties, type MouseEvent } from 'react'
import type { ExpandedState, RowSelectionState } from '@tanstack/react-table'
import { useAppDispatch, useAppSelector } from '@state/store'
import { toast } from 'react-toastify'
import { Section } from '@ynput/ayon-react-components'

import { DetailsDialog, useVersionUploadContext } from '@shared/components'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { useEntityActionsMenuItems } from '@shared/containers/Actions'
import { FilterPane, useScopeAttributes, type ListFilterProps } from '@shared/containers/RowsFilter'
import type { FilterFieldType } from '@shared/components/SearchFilter/useBuildFilterOptions'
import {
  getAttribFilterValues,
  hasFolderFilter,
  matchesFolderFilter,
} from '@shared/containers/Slicer/util/hierarchyFilter'
import { useProjectContext } from '@shared/context'
import { getRequestErrorString } from '@shared/util'
import { setFocusedTasks, setPairing, updateBrowserFilters } from '@state/context'
import useFocusedFoldersTasks from '@hooks/useFocusedFoldersTasks'
import type { TaskData, TaskGroup } from '@/helpers/parseTasksList'
import NoEntityFound from '@components/NoEntityFound'
import { openViewer } from '@/features/viewer'
import { getPairingColor } from '@/helpers/getPairingColor'

const FILTER_TYPES: FilterFieldType[] = ['taskType', 'status', 'assignees', 'tags', 'attributes']

const getTaskFilterValues = (task: TaskData) => ({
  taskType: task.taskType,
  status: task.status,
  assignees: task.assignees,
  tags: task.tags,
  ...getAttribFilterValues(task.attrib),
})

const NO_TASKS: TaskGroup[] = []

interface TaskListProps extends ListFilterProps {
  style?: CSSProperties
  autoSelect?: boolean
  /** the tasks' web actions in the right-click menu */
  showActions?: boolean
}

const TaskList = ({
  style = {},
  autoSelect = false,
  showActions = false,
  filter,
  onFilterChange,
}: TaskListProps) => {
  const { getTaskType } = useProjectContext()

  const dispatch = useAppDispatch()

  const projectName = useAppSelector((state) => state.project.name)
  const folderIds = useAppSelector((state) => state.context.focused.folders)
  const focusedTasks = useAppSelector((state) => state.context.focused.tasks)
  const previousTasksNames = useAppSelector((state) => state.context.focused.tasksNames)
  const pairing = useAppSelector((state) => state.context.pairing)

  const { onOpenVersionUpload } = useVersionUploadContext()

  const [showDetail, setShowDetail] = useState(false)
  const [search, setSearch] = useState<string>()
  // groups start open
  const [expanded, setExpanded] = useState<ExpandedState>(true)

  //
  // Hooks
  //

  // tasks of the same name (in several folders) come as one group
  const { data = [], isFetching, isError, error } = useFocusedFoldersTasks()
  // without a folder the skipped query still has the tasks of the last one
  const allTasksData = folderIds.length ? data : NO_TASKS

  // a group keeps its tasks that match
  const tasksData = useMemo(() => {
    if (!hasFolderFilter(filter)) return allTasksData
    const matches = ({ data }: { data: TaskData }) =>
      matchesFolderFilter(filter, getTaskFilterValues(data))
    return allTasksData.flatMap((node) => {
      if (!node.children) return matches(node) ? node : []
      const children = node.children.filter(matches)
      return children.length ? { ...node, children } : []
    })
  }, [allTasksData, filter])

  const tasks = useMemo(
    () => tasksData.flatMap((node) => node.children || node).map((node) => node.data),
    [tasksData],
  )
  const attributes = useScopeAttributes('task')
  const filterRows = useMemo(
    () => allTasksData.flatMap((node) => node.children || node),
    [allTasksData],
  )

  // when folder selection changes try to keep the same task(name) selected
  // once per selection: a reload of the same folders leaves the tasks the user picked since
  const matchedFolderIdsRef = useRef<string[]>()
  useEffect(() => {
    if (!autoSelect || isFetching || isError || matchedFolderIdsRef.current === folderIds) return
    matchedFolderIdsRef.current = folderIds
    if (tasks.length && previousTasksNames.length) {
      // filter out tasks with different names to
      selectTasks(tasks.filter((task) => previousTasksNames.includes(task.name)))
    }
  }, [folderIds, isFetching, isError, autoSelect, tasks, dispatch])

  useEffect(() => {
    if (isError) toast.error(`Unable to load tasks.`, { toastId: 'task-list-error' })
  }, [isError])

  //
  // Handlers
  //

  const selectTasks = (selected: TaskData[]) => {
    const ids = selected.map((task) => task.id)
    dispatch(setPairing(ids.map((taskId) => ({ taskId }))))
    dispatch(
      setFocusedTasks({
        ids,
        names: selected.map((task) => task.name),
        subTypes: selected.map((task) => task.taskType),
      }),
    )
  }

  const onRowSelectionChange = (selection: RowSelectionState) => {
    const selected = Object.keys(selection).flatMap(
      (id) => tasks.find((task) => task.id === id) || [],
    )
    // the arrow keys pass over a group: the selection stays until the next task
    if (!selected.length && Object.keys(selection).length) return
    selectTasks(selected)
  }

  // a click below the tasks
  const handleDeselect = (e: MouseEvent) => {
    if (!(e.target as Element).closest('tr')) selectTasks([])
  }

  const handleFilterProductsBySelected = (selected: string[] = []) => {
    // get taskTypes based on selected tasks
    const taskTypes = selected.flatMap(
      (taskId) => tasks.find((task) => task.id === taskId)?.taskType ?? [],
    )

    // filter out duplicates
    const uniqueTaskTypes = [...new Set(taskTypes)]

    dispatch(updateBrowserFilters({ productTaskTypes: uniqueTaskTypes }))
  }

  // viewer open
  const viewerIsOpen = useAppSelector((state) => state.viewer.isOpen)

  const openInViewer = (id: string, quickView: boolean) => {
    if (id && !viewerIsOpen) {
      dispatch(openViewer({ taskId: id, projectName: projectName, quickView }))
    }
  }

  // CONTEXT MENU
  const buildActionsItems = useEntityActionsMenuItems()
  const getMenuItems: SimpleTableRowContextMenuBuilder = (
    _e,
    { rowId, selectedRows: selected },
  ) => {
    const task = tasks.find((task) => task.id === rowId)
    // a group has no menu
    if (!task) return []
    // the menu acts on the selected tasks
    if (!focusedTasks.includes(rowId)) selectTasks([task])

    const selectedIds = new Set(selected)

    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => openInViewer(selected[0], false),
      },
      ...(showActions
        ? buildActionsItems(
            tasks
              .filter((task) => selectedIds.has(task.id))
              .map(({ id, taskType }) => ({
                id,
                projectName: projectName ?? '',
                entityType: 'task',
                subType: taskType,
              })),
          )
        : []),
      {
        label: 'Upload version',
        icon: 'upload',
        command: () =>
          onOpenVersionUpload?.({
            taskId: selected[0],
            folderId: tasks.find((task) => task.id === selected[0])?.folderId,
          }),
        disabled: selected.length !== 1,
        hidden: !onOpenVersionUpload,
      },
      {
        label: `Filter products by task${selected.length > 1 ? 's' : ''}`,
        icon: 'filter_list',
        command: () => handleFilterProductsBySelected(selected),
      },
      {
        label: 'Add to list (deprecated)',
        icon: 'list_alt_add',
        disabled: true,
      },
      {
        label: 'Detail',
        command: () => setShowDetail(true),
        icon: 'database',
      },
    ]
  }

  //
  // Rows
  //

  const rows = useMemo<SimpleTableRow[]>(() => {
    const taskRow = (task: TaskData): SimpleTableRow => ({
      id: task.id,
      name: task.name,
      label: task.label || task.name,
      icon: task.active ? getTaskType(task.taskType)?.icon : 'visibility_off',
      // an inactive task stays grey
      iconColor: task.active ? getPairingColor(pairing, task.id) : undefined,
      inactive: !task.active,
      // tasks of several folders differ by their folder, the icon shows the type
      badge: folderIds.length > 1 ? task.folderName : task.taskType,
      subRows: [],
      data: { id: task.id },
    })

    return tasksData.map(({ key, data, children }) => {
      if (!children) return taskRow(data)
      const [first] = children
      return {
        id: key,
        name: data.name,
        label: first.data.label || data.name,
        icon: getTaskType(first.data.taskType)?.icon,
        badge: first.data.taskType,
        inactive: children.every((child) => !child.data.active),
        subRows: children.map((child) => taskRow(child.data)),
        data: { id: key },
      }
    })
  }, [tasksData, pairing, folderIds, getTaskType])

  const noTasks = !isFetching && !isError && !allTasksData.length

  //
  // Render
  //

  return (
    <Section style={style}>
      <FilterPane
        title="Tasks"
        subject="tasks"
        projectName={projectName ?? ''}
        search={search}
        onSearch={setSearch}
        searchPasteList
        scope="task"
        filterTypes={FILTER_TYPES}
        filterRows={filterRows}
        attributes={attributes}
        filter={filter}
        onFilterChange={onFilterChange}
        noMatches={
          !isFetching && !noTasks && !isError && !rows.length && 'No tasks match the filter'
        }
      >
        {noTasks ? (
          <NoEntityFound
            type="task"
            label={!folderIds.length ? 'Select a folder to see its tasks' : undefined}
          />
        ) : (
          <SimpleTableProvider
            rowSelection={Object.fromEntries(focusedTasks.map((id) => [id, true]))}
            onRowSelectionChange={onRowSelectionChange}
            expanded={expanded}
            setExpanded={setExpanded}
          >
            <SimpleTable
              data={rows}
              isLoading={isFetching}
              error={isError ? getRequestErrorString(error) : undefined}
              isExpandable={rows.some((row) => row.subRows.length)}
              globalFilter={search}
              emptyMessage="No tasks found"
              enableClickToDeselect={false}
              onClick={handleDeselect}
              rowContextMenuBuilders={[getMenuItems]}
            >
              {(props, row) => (
                <SimpleTableCellTemplate
                  {...props}
                  pt={{ text: { title: row.original.name } }}
                  // a group opens and closes
                  onClick={row.getCanExpand() ? props.onExpandClick : props.onClick}
                  onKeyDown={(e) => {
                    if (e.key !== ' ') return props.onKeyDown?.(e)
                    e.preventDefault()
                    e.stopPropagation()
                    if (row.getCanExpand()) return props.onExpandClick?.(e)
                    openInViewer(focusedTasks[0] || row.id, true)
                  }}
                />
              )}
            </SimpleTable>
          </SimpleTableProvider>
        )}
      </FilterPane>
      <DetailsDialog
        projectName={projectName ?? undefined}
        entityType="task"
        entityIds={focusedTasks}
        visible={showDetail}
        onHide={() => setShowDetail(false)}
      />
    </Section>
  )
}

export default TaskList
