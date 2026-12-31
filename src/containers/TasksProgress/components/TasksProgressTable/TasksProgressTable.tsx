// PrimeReact components
import { DataTable, DataTableBaseProps, DataTableColumnResizeEndEvent } from 'primereact/datatable'
import { Column } from 'primereact/column'

// Styling
import './TaskProgressTable.scss'
import { Cells } from './TasksProgressTable.styled'

// Components
import { FolderBody } from '../FolderBody/FolderBody'
import { TaskColumnHeader } from '../TaskColumnHeader/TaskColumnHeader'
import { TasksProgressLoadingTable } from '../TasksProgressLoadingTable/TasksProgressLoadingTable'
import { TaskStatusBar } from '../TaskStatusBar/TaskStatusBar'
import { TaskTypeCell } from '../TaskTypeCell/TaskTypeCell'
import ParentBody from '../ParentBody/ParentBody'
import { Body } from '../FolderBody/FolderBody.styled'

// State management
import { useAppDispatch, useAppSelector } from '@state/store'
import { selectProgress } from '@state/progress'
import { setFocusedTasks } from '@state/context'

// Types
import type {
  FolderRow,
  TaskTypeRow,
  TaskTypeStatusBar,
} from '../../helpers/formatTaskProgressForTable'
import type { ProgressTask } from '@queries/tasksProgress/getTasksProgress'
import type { AssigneeOption, Status, TaskType, EnumItem } from '@shared/api'
import { getSelectableAssignees } from '@shared/util'

// Hooks
import { useEffect, useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { InView } from 'react-intersection-observer'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import { useEntityActionsMenuItems } from '@shared/containers/Actions'
import { useTaskProgressViewSettings } from '@shared/containers'

// Helpers
import { useFolderSort } from '../../hooks'
import { getTaskTypeColumns } from '@containers/TasksProgress/helpers/getTaskTypeColumns'
import { taskStatusSortFunction } from '@containers/TasksProgress/helpers/taskStatusSortFunction'
import clsx from 'clsx'
import { useEntityListsContext } from '@pages/ProjectListsPage/context'
import { useScopedDetailsPanel } from '@shared/context'

export type TaskFieldChange = (
  task: string,
  key: 'status' | 'assignee' | 'priority',
  added: string[],
  removed: string[],
) => void

interface TasksProgressTableProps
  extends Omit<DataTableBaseProps<any>, 'onChange' | 'expandedRows'> {
  tableRef: React.RefObject<any>
  tableData: FolderRow[]
  tasksById: Map<string, ProgressTask> // of the project, not only the rows shown
  projectName: string
  isLoading: boolean
  activeTask: string | null
  selectedAssignees: string[]
  taskStatuses: Status[]
  folderStatuses: Status[]
  taskTypes: TaskType[]
  priorities: EnumItem[]
  users: AssigneeOption[]
  allExpanded: boolean
  expandedRows: string[]
  collapsedRows: string[]
  onExpandRow: (folderId: string) => void
  collapsedParents: string[]
  onCollapseRow: (folderId: string) => void
  onChange: TaskFieldChange
  onSelection: (taskId: string, meta: boolean, shift: boolean) => void
  onOpenViewer: ({
    taskId,
    folderId,
    quickView,
  }: {
    taskId?: string
    folderId?: string
    quickView?: boolean
  }) => void
}

export const TasksProgressTable = ({
  tableRef,
  tableData = [],
  tasksById,
  projectName,
  isLoading,
  activeTask,
  selectedAssignees = [],
  taskStatuses = [], // project task statuses schema
  folderStatuses = [], // project folder statuses schema
  taskTypes = [], // project task types schema
  priorities = [], // project priorities schema
  users = [], // users in the project
  allExpanded,
  expandedRows = [],
  collapsedRows = [],
  onExpandRow,
  collapsedParents = [],
  onCollapseRow,
  onChange,
  onSelection,
  onOpenViewer,
  ...props
}: TasksProgressTableProps) => {
  const selectedTasks = useAppSelector((state) => state.context.focused.tasks) as string[]
  const progressSelected = useAppSelector((state) => state.progress.selected)
  const { isOpen: detailsOpen, setOpen } = useScopedDetailsPanel('progress')
  const dispatch = useAppDispatch()

  // HACK: this forces a complete rerender of the table
  // used for resetting the column widths
  const [reloadTable, setReloadTable] = useState(false)
  const forceReloadTable = () => setReloadTable(true)
  useEffect(() => {
    if (!reloadTable) return

    // timeout to reset reloadTable after 1 second
    const timeout = setTimeout(() => {
      setReloadTable(false)
    }, 0)

    return () => clearTimeout(timeout)
  }, [reloadTable])

  const { taskTypeKeys, majorityTasksNumber } = useMemo(
    () => getTaskTypeColumns(tableData, taskTypes),
    [tableData, taskTypes],
  )

  const sortFolderFunction = useFolderSort(tableData)

  const togglePanel = (open: boolean = true) => {
    setOpen(open)
  }

  const { openAddToListDialog } = useEntityListsContext()

  const buildActionsItems = useEntityActionsMenuItems()

  const buildContextMenu = (selection: string[], taskId: string) => {
    const selectedEntities = selection.map((id) => ({ entityId: id, entityType: 'task' }))
    return [
      {
        label: detailsOpen ? 'Hide details' : 'Show details',
        icon: 'dock_to_left',
        shortcut: detailsOpen ? 'Escape' : 'Double click',
        command: () => togglePanel(!detailsOpen),
      },
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => onOpenViewer({ taskId, quickView: true }),
      },
      ...buildActionsItems(
        selection.map((id) => ({
          id,
          projectName,
          entityType: 'task',
          subType: tasksById.get(id)?.taskType,
        })),
      ),
      {
        label: 'Add to list',
        icon: 'list_alt_add',
        command: () => openAddToListDialog('task', selectedEntities),
      },
    ]
  }

  const [ctxMenuShow] = useCreateContextMenu()

  const handleContextMenu = (e: MouseEvent<HTMLDivElement>, taskId: string) => {
    // check if the click is within selection already
    let selection = selectedTasks
    const inSelection = selectedTasks.includes(taskId)
    // if not in selection, clear selection and select the task
    if (!inSelection) {
      selection = [taskId]
      // update the selection
      onSelection(taskId, false, false)
    }

    // show context menu
    ctxMenuShow(e, buildContextMenu(selection, taskId))
  }

  const { columns, onUpdateColumns } = useTaskProgressViewSettings()

  const resolveColumnWidth = (taskType: string, useDefault?: boolean) => {
    const screenWidthMultiple = (min: number, max: number, target: number): number => {
      // target is percentage of the screen width
      const screenWidth = window.innerWidth
      const width = screenWidth * (target / 100)
      return Math.round(Math.min(max, Math.max(min, width)))
    }

    const column = columns.find((col) => col.name === taskType)
    const savedWidth = column?.width
    const fullWidth = screenWidthMultiple(180, 250, 13)
    const compactWidth = screenWidthMultiple(80, 150, 10)
    const minWidthPerTask = detailsOpen ? compactWidth : fullWidth
    const defaultWidth = majorityTasksNumber[taskType] * minWidthPerTask
    if (useDefault) return defaultWidth
    return savedWidth || defaultWidth
  }

  const handleColumnResize = (e: DataTableColumnResizeEndEvent) => {
    const taskType = e.column.props?.field
    if (!taskType) return console.error('Resize error: No task type found')

    const currentWidth = resolveColumnWidth(taskType)

    const delta = e.delta
    const newWidth = currentWidth + delta

    // Update the columns array
    const updatedColumns = [...columns]
    const existingColumnIndex = updatedColumns.findIndex((col) => col.name === taskType)

    if (existingColumnIndex >= 0) {
      updatedColumns[existingColumnIndex] = {
        ...updatedColumns[existingColumnIndex],
        width: newWidth,
      }
    } else {
      updatedColumns.push({
        name: taskType,
        visible: true,
        width: newWidth,
      })
    }

    onUpdateColumns(updatedColumns)
  }

  const resetColumnWidth = (taskType?: string) => {
    if (!taskType) return console.error('Width reset error: No task type found')

    // Remove width from the specific column
    const updatedColumns = columns
      .map((col) => (col.name === taskType ? { ...col, width: undefined } : col))
      .filter(
        (col) => col.name !== taskType || col.visible !== undefined || col.pinned !== undefined,
      )

    onUpdateColumns(updatedColumns)
    forceReloadTable()
  }

  const tableWrapperEl = (tableRef.current?.getElement() as HTMLElement)?.querySelector(
    '.p-datatable-wrapper',
  )

  const buildColumnHeaderMenuItems = (taskType: string) => [
    {
      label: 'Reset column width',
      icon: 'width',
      command: () => resetColumnWidth(taskType),
    },
  ]

  const handleColumnHeaderContextMenu = (
    e: MouseEvent<HTMLTableCellElement, globalThis.MouseEvent>,
    taskType: string,
  ) => {
    e.preventDefault()
    ctxMenuShow(e, buildColumnHeaderMenuItems(taskType))
  }

  const handleFolderOpen = (folderId: string) => {
    // update the selected progress
    dispatch(selectProgress({ ids: [folderId], type: 'folder' }))
    // remove any selected tasks
    dispatch(setFocusedTasks([]))
    // open the details panel
    togglePanel(true)
  }

  const getIsExpanded = (id: string) =>
    (allExpanded || expandedRows.includes(id)) && !collapsedRows.includes(id)

  if (isLoading) return <TasksProgressLoadingTable rows={20} />

  if (reloadTable) return null

  return (
    <DataTable
      ref={tableRef}
      value={tableData}
      resizableColumns
      columnResizeMode="expand"
      onColumnResizeEnd={handleColumnResize}
      onColumnResizerClick={(e) => e.originalEvent.stopPropagation()}
      onColumnResizerDoubleClick={(e) => {
        e.originalEvent.stopPropagation()
        resetColumnWidth(e.column.props.field)
      }}
      scrollable
      scrollHeight="flex"
      sortField="__folderKey"
      sortOrder={1}
      sortMode="single"
      style={{ overflow: 'hidden' }}
      pt={{
        thead: { style: { zIndex: 101, height: 36 } },
      }}
      className="tasks-progress-table"
      rowClassName={(rowData: FolderRow) => (rowData.__isParent ? 'parent-row' : 'folder-row')}
      {...props}
    >
      <Column
        field="__folderKey"
        header="Folder"
        frozen
        resizeable
        sortable
        sortFunction={sortFolderFunction}
        style={{ zIndex: 100, maxWidth: detailsOpen ? 250 : 300, width: detailsOpen ? 250 : 300 }}
        headerStyle={{ zIndex: 400 }}
        bodyStyle={{ paddingLeft: 0 }}
        body={(row: FolderRow) =>
          row.__isParent ? (
            <ParentBody
              name={row._folder}
              folderCount={row._folderCount}
              taskCount={row._taskCount}
              isCollapsed={collapsedParents.includes(row.__folderId)}
              onCollapseToggle={() => onCollapseRow(row.__folderId)}
            />
          ) : (
            <FolderBody
              folder={{
                id: row.__folderId,
                name: row._folder,
                folderType: row.__folderType,
                status: folderStatuses.find((s) => s.name === row.__folderStatus),
                updatedAt: row.__folderUpdatedAt,
                thumbnailHash: row.__folderThumbnailHash,
              }}
              isSelected={
                progressSelected.type === 'folder' && progressSelected.ids.includes(row.__folderId)
              }
              projectName={row.__projectName}
              isExpanded={getIsExpanded(row.__folderId)}
              onExpandToggle={() => onExpandRow(row.__folderId)}
              onFolderOpen={handleFolderOpen}
              onSpaceKey={() => onOpenViewer({ folderId: row.__folderId, quickView: true })}
            />
          )
        }
      />
      <Column
        field={'_complete'}
        header={'Done'}
        // fits the label next to the sort icon
        style={{ maxWidth: 80, width: 80 }}
        resizeable
        body={(row: FolderRow) =>
          row._complete !== undefined && (
            <Body style={{ minWidth: 'unset' }}>
              <span>{`${Math.round(row._complete)}%`}</span>
            </Body>
          )
        }
        sortable
        sortFunction={sortFolderFunction}
      />
      {taskTypeKeys.map((taskTypeKey) => (
        <Column
          key={taskTypeKey}
          field={taskTypeKey}
          resizeable
          header={<TaskColumnHeader taskType={taskTypeKey} />}
          sortable
          sortFunction={(e) => sortFolderFunction(e, taskStatusSortFunction(taskStatuses))}
          pt={{
            bodyCell: { style: { padding: 0 } },
            headerCell: { onContextMenu: (e) => handleColumnHeaderContextMenu(e, taskTypeKey) },
          }}
          style={{ width: resolveColumnWidth(taskTypeKey) }}
          className={clsx('column', 'task-column', taskTypeKey)}
          headerClassName={clsx('column-header', 'task-column', 'task-column-header', taskTypeKey)}
          body={(rowData) => {
            // the bar at the top with all the status colours
            if (rowData.__isParent) {
              const taskCellData = rowData[taskTypeKey] as TaskTypeStatusBar

              return <TaskStatusBar statuses={taskStatuses} statusCounts={taskCellData} />
            }

            const taskCellData = rowData[taskTypeKey] as TaskTypeRow
            const taskType = taskTypes.find((t) => t.name === taskTypeKey)
            if (!taskCellData) return null

            return (
              <Cells className="cells">
                {taskCellData.tasks.map((task) => {
                  const assigneeOptions = getSelectableAssignees(
                    users,
                    selectedTasks.length > 1 ? selectedAssignees : task.assignees,
                  )

                  const handleCellClick = (e: MouseEvent<HTMLDivElement>) => {
                    // check if the click is editable item
                    const target = e.target as HTMLElement
                    if (target.closest('.editable')) {
                      return
                    }

                    onSelection(task.id, e.metaKey || e.ctrlKey, e.shiftKey)
                  }

                  // handle hitting enter or space on the cell
                  const handleCellKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
                    if (e.key === 'Enter') {
                      onSelection(task.id, e.metaKey || e.ctrlKey, e.shiftKey)
                    }
                    if (e.key === ' ') {
                      e.preventDefault()
                      onOpenViewer({ taskId: task.id, quickView: true })
                    }
                  }

                  const handleCellDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
                    // check if the click is editable item
                    const target = e.target as HTMLElement
                    if (target.closest('.editable')) {
                      return
                    }
                    togglePanel()
                  }

                  const isExpanded = getIsExpanded(task.folder?.id)
                  const isSelected = selectedTasks.includes(task.id)
                  const isActive = progressSelected.type === 'task' && activeTask === task.id

                  return (
                    <InView
                      root={tableWrapperEl}
                      rootMargin="100px 100px 100px 100px"
                      key={task.id}
                    >
                      {({ inView, ref }) => (
                        <div
                          key={task.id}
                          ref={ref}
                          style={{ display: 'flex', width: '100%' }}
                          data-task-id={task.id}
                          className={clsx('cell-wrapper', {
                            selected: isSelected,
                            active: isActive,
                          })}
                        >
                          {inView ? (
                            <TaskTypeCell
                              isActive={isActive}
                              isSelected={isSelected}
                              isMultipleSelected={selectedTasks.length > 1}
                              onClick={handleCellClick}
                              onKeyDown={handleCellKeyDown}
                              onDoubleClick={handleCellDoubleClick}
                              onContextMenu={(e) => handleContextMenu(e, task.id)}
                              tabIndex={0}
                              task={task}
                              selectedAssignees={selectedAssignees}
                              assigneeOptions={assigneeOptions}
                              isExpanded={isExpanded}
                              taskIcon={taskType?.icon || ''}
                              statuses={taskStatuses}
                              priorities={priorities}
                              onChange={onChange}
                            />
                          ) : (
                            <div style={{ height: isExpanded ? 118 : 42, flex: 1 }}></div>
                          )}
                        </div>
                      )}
                    </InView>
                  )
                })}
              </Cells>
            )
          }}
        />
      ))}
    </DataTable>
  )
}
