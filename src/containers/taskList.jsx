import { useState, useMemo, useEffect, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { toast } from 'react-toastify'
import { Section } from '@ynput/ayon-react-components'

import { DetailsDialog, useVersionUploadContext } from '@shared/components'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
} from '@shared/containers/SimpleTable'
import { useProjectContext } from '@shared/context'
import { getRequestErrorString } from '@shared/util'
import { setFocusedTasks, setPairing, updateBrowserFilters } from '@state/context'
import { useGetTasksQuery } from '@queries/getTasks'
import NoEntityFound from '@components/NoEntityFound'
import { openViewer } from '@/features/viewer'
import { getPairingColor } from '@/helpers/getPairingColor'
import { PanelTitle } from './PanelTitle.styled'

const TaskList = ({ style = {}, autoSelect = false }) => {
  const { getTaskType } = useProjectContext()

  const dispatch = useDispatch()

  const projectName = useSelector((state) => state.project.name)
  const folderIds = useSelector((state) => state.context.focused.folders)
  const focusedTasks = useSelector((state) => state.context.focused.tasks)
  const previousTasksNames = useSelector((state) => state.context.focused.tasksNames)
  const pairing = useSelector((state) => state.context.pairing)
  const userName = useSelector((state) => state.user.name)

  const { onOpenVersionUpload } = useVersionUploadContext()

  const [showDetail, setShowDetail] = useState(false)
  // groups start open
  const [expanded, setExpanded] = useState(true)

  //
  // Hooks
  //

  // tasks of the same name (in several folders) come as one group
  const {
    data: tasksData = [],
    isFetching,
    isError,
    error,
  } = useGetTasksQuery({ projectName, folderIds, userName }, { skip: !folderIds.length })

  const tasks = useMemo(
    () => tasksData.flatMap((node) => node.children || node).map((node) => node.data),
    [tasksData],
  )

  // when folder selection changes try to keep the same task(name) selected
  // once per selection: a reload of the same folders leaves the tasks the user picked since
  const matchedFolderIdsRef = useRef()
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

  const selectTasks = (selected) => {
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

  const onRowSelectionChange = (selection) => {
    const selected = Object.keys(selection).flatMap(
      (id) => tasks.find((task) => task.id === id) || [],
    )
    // the arrow keys pass over a group: the selection stays until the next task
    if (!selected.length && Object.keys(selection).length) return
    selectTasks(selected)
  }

  // a click below the tasks
  const handleDeselect = (e) => {
    if (!e.target.closest('tr')) selectTasks([])
  }

  const handleFilterProductsBySelected = (selected = []) => {
    // get taskTypes based on selected tasks
    const taskTypes = selected.map((taskId) => tasks.find((task) => task.id === taskId)?.taskType)

    // filter out duplicates
    const uniqueTaskTypes = [...new Set(taskTypes)]

    dispatch(updateBrowserFilters({ productTaskTypes: uniqueTaskTypes }))
  }

  // viewer open
  const viewerIsOpen = useSelector((state) => state.viewer.isOpen)

  const openInViewer = (id, quickView) => {
    if (id && !viewerIsOpen) {
      dispatch(openViewer({ taskId: id, projectName: projectName, quickView }))
    }
  }

  // CONTEXT MENU
  const getMenuItems = (_e, { rowId, selectedRows: selected }) => {
    const task = tasks.find((task) => task.id === rowId)
    // a group has no menu
    if (!task) return []
    // the menu acts on the selected tasks
    if (!focusedTasks.includes(rowId)) selectTasks([task])

    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => openInViewer(selected[0], false),
      },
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

  const rows = useMemo(() => {
    const taskRow = (task) => ({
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

  const noTasks = !isFetching && !isError && !rows.length

  //
  // Render
  //

  return (
    <Section style={style}>
      <Container>
        <PanelTitle>Tasks</PanelTitle>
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
                    if (e.key !== ' ') return props.onKeyDown(e)
                    e.preventDefault()
                    e.stopPropagation()
                    if (row.getCanExpand()) return props.onExpandClick(e)
                    openInViewer(focusedTasks[0] || row.id, true)
                  }}
                />
              )}
            </SimpleTable>
          </SimpleTableProvider>
        )}
      </Container>
      <DetailsDialog
        projectName={projectName}
        entityType="task"
        entityIds={focusedTasks}
        visible={showDetail}
        onHide={() => setShowDetail(false)}
      />
    </Section>
  )
}

export default TaskList
