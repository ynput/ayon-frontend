import { useState, useMemo, useRef, useEffect } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { Section } from '@ynput/ayon-react-components'

import { TreeTable } from 'primereact/treetable'
import { Column } from 'primereact/column'

import { DetailsDialog, useVersionUploadContext } from '@shared/components'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import { useTableKeyboardNavigation, extractIdFromClassList } from '@shared/containers/Feed'
import { setFocusedTasks, setPairing, setUri, updateBrowserFilters } from '@state/context'
import { toast } from 'react-toastify'
import { useGetTasksQuery } from '@queries/getTasks'
import NoEntityFound from '@components/NoEntityFound'
import { openViewer } from '@/features/viewer'
import {
  COMPARE_MENU_ITEM,
  isCompareKey,
  useCompareInViewer,
} from '@containers/Viewer/useCompareInViewer'
import clsx from 'clsx'
import useTableLoadingData from '@hooks/useTableLoadingData'
import { CellWithIcon } from '@components/icons'
import { useProjectContext } from '@shared/context'
import { FlatHeaderTablePanel } from './FlatHeaderTablePanel.styled'
import { useGetBundleAddon } from '@shared/hooks'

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

  const tableRef = useRef(null)

  //
  // Hooks
  //

  let {
    data: tasksData = [],
    isFetching,
    isError,
  } = useGetTasksQuery({ projectName, folderIds, userName }, { skip: !folderIds.length })

  const selectedTasks = useMemo(() => {
    const r = {}
    for (const tid of focusedTasks) r[tid] = true
    return r
  }, [focusedTasks])

  // when folder selection changes try to keep the same task(name) selected
  useEffect(() => {
    if (autoSelect && !isFetching && tasksData.length && previousTasksNames.length) {
      // filter out tasks with different names to

      const matchedTasks = tasksData.filter((task) => previousTasksNames.includes(task.data.name))

      const matchedTasksIds = matchedTasks.map((task) => task.data.id)
      const matchedTasksNames = matchedTasks.map((task) => task.data.name)
      const matchedTasksSubTypes = matchedTasks.map((task) => task.data.taskType)

      dispatch(
        setFocusedTasks({
          ids: matchedTasksIds,
          names: matchedTasksNames,
          subTypes: matchedTasksSubTypes,
        }),
      )
      // set pairing
      setPairs(matchedTasksIds)
    }
  }, [folderIds, isFetching, autoSelect, tasksData, dispatch])

  //
  // Handlers
  //

  const setPairs = (taskIds) => {
    let pairs = []
    for (const tid of taskIds) {
      pairs.push({
        taskId: tid,
      })
    }
    dispatch(setPairing(pairs))
  }

  const onSelectionChange = (event) => {
    const taskIds = Object.keys(event.value).filter((k) => k.length === 32)

    setPairs(taskIds)

    const names = [],
      subTypes = []
    for (const tid of taskIds) {
      const task = tasksData.find((t) => t.data?.id === tid)
      if (task) {
        names.push(task.data?.name)
        subTypes.push(task.data?.taskType)
      }
    }

    dispatch(setFocusedTasks({ ids: taskIds, names, subTypes }))
  }

  const handleFilterProductsBySelected = (selected = []) => {
    // get taskTypes based on selected tasks
    const taskTypes = selected.map(
      (taskId) => tasksData.find((task) => task.data.id === taskId)?.data?.taskType,
    )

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
  const compareInViewer = useCompareInViewer()
  const compareTasks = (taskIds) =>
    compareInViewer(
      projectName,
      taskIds.map((taskId) => ({ taskId })),
    )

  const handleTableKeyDown = useTableKeyboardNavigation({
    tableRef,
    treeData: tasksData,
    selection: selectedTasks,
    onSelectionChange: ({ object }) => onSelectionChange({ value: object }),
  })

  const handleKeyDown = (event) => {
    if (event.key === ' ') {
      event.preventDefault()
      const firstSelected = Object.keys(selectedTasks)[0]
      openInViewer(firstSelected, true)
    }

    if (isCompareKey(event) && Object.keys(selectedTasks).length === 2) {
      event.preventDefault()
      compareTasks(Object.keys(selectedTasks))
      return
    }

    // if using arrow keys change selection
    handleTableKeyDown(event)
  }

  const { getBundleAddonVersion } = useGetBundleAddon()
  const hasReviewAddon = !!getBundleAddonVersion('review', { minVersion: '1.0.18' })

  // CONTEXT MENU
  const ctxMenuItems = (selected = []) => {
    const firstSelected = selected[0]
    const firstSelectedData = tasksData.find((task) => task.data.id === firstSelected)

    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => openInViewer(selected[0], false),
      },
      {
        ...COMPARE_MENU_ITEM,
        command: () => compareTasks(selected),
        hidden: !hasReviewAddon || selected.length !== 2,
      },
      {
        label: 'Upload version',
        icon: 'upload',
        command: () =>
          onOpenVersionUpload?.({
            taskId: selected[0],
            folderId: firstSelectedData?.data?.folderId,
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

  const [ctxMenuShow] = useCreateContextMenu()

  const onContextMenu = (event) => {
    let newFocused = [...focusedTasks]
    const itemId = event.node.data.id
    if (itemId && !focusedTasks?.includes(itemId)) {
      // if the selection does not include the clicked node, new selection is the clicked node
      newFocused = [itemId]
      const subType = event.node.data.taskType
      const name = event.node.data.name
      // update selection state
      dispatch(setPairing([{ taskId: itemId }]))
      dispatch(setFocusedTasks({ ids: [itemId], subTypes: [subType], names: [name] }))
    }

    ctxMenuShow(event.originalEvent, ctxMenuItems(newFocused))
  }

  const nameRenderer = (node) => {
    const isActive = node.data.active
    const isGroup = node.data.isGroup

    const generateIcon = () => {
      if (!isActive) return 'visibility_off'
      if (isGroup) return 'folder'
      return getTaskType(node.data.taskType)?.icon
    }

    let className = ''

    // Apply color styles only if item is active, the inactive item will remain gray
    if (isActive) {
      let i = 0
      for (const pair of pairing) {
        i++
        if (pair.taskId === node.data.id) {
          className = `row-hl-${i}`
          break
        }
      }
    }

    const opacityStyle = isActive ? { opacity: 1 } : { opacity: 0.5 }

    return (
      <CellWithIcon
        icon={generateIcon()}
        text={node.data.label}
        iconClassName={className}
        name={node.data.name}
        iconStyle={opacityStyle}
        textStyle={opacityStyle}
      />
    )
  }

  const renderTaskType = (node) => {
    const isActive = node.data.active
    const taskType = node.data.taskType
    const resolveActiveOpacity = { opacity: isActive ? 1 : 0.3 }
    return <span style={resolveActiveOpacity}>{taskType}</span>
  }

  // every hook runs before the early return below, or React fails with error #300
  const tableData = useTableLoadingData(tasksData, isFetching, 6)

  if (isError) {
    // runs on every render while the request fails: one toast, not one per render
    toast.error(`Unable to load tasks.`, { toastId: 'task-list-error' })
    return <>Error</>
  }

  const handleDeselect = (e) => {
    const tableRefElement = tableRef.current?.getElement()

    const tableHeader = tableRefElement?.querySelector('table')
    const table = tableRefElement?.querySelector('.p-treetable-scrollable-body-table')

    // check if e.target is inside either table or tableHeader
    // do nothing
    if (tableHeader?.contains(e.target) || table?.contains(e.target)) return

    // deselect all
    dispatch(setFocusedTasks({ ids: [], names: [], subTypes: [] }))
    // remove paring
    dispatch(setPairing([]))
  }

  const noTasks = !isFetching && tasksData.length === 0
  // rows only indent for the expander when tasks are grouped (same name in several folders)
  const hasGroups = tasksData.some((task) => task.children?.length)

  //
  // Render
  //

  return (
    <Section style={style}>
      <FlatHeaderTablePanel>
        <DetailsDialog
          projectName={projectName}
          entityType="task"
          entityIds={focusedTasks}
          visible={showDetail}
          onHide={() => setShowDetail(false)}
        />
        {noTasks ? (
          <NoEntityFound
            type="task"
            label={!folderIds.length ? 'Select a folder to see its tasks' : undefined}
          />
        ) : (
          <TreeTable
            value={tableData}
            scrollable="true"
            scrollHeight="100%"
            emptyMessage=" "
            selectionMode="multiple"
            selectionKeys={selectedTasks}
            onSelectionChange={onSelectionChange}
            onContextMenu={onContextMenu}
            className={clsx('no-row-dividers', { loading: isFetching })}
            ref={tableRef}
            rowClassName={(rowData) => ({
              ['id-' + rowData.key]: true,
              compact: true,
              loading: isFetching,
            })}
            pt={{
              root: {
                onKeyDown: handleKeyDown,
                onClick: handleDeselect,
              },
            }}
          >
            <Column field="name" header="Task" expander={hasGroups} body={nameRenderer} />
            {folderIds.length > 1 && <Column field="folderName" header="Folder" />}
            <Column
              field="taskType"
              header="Task type"
              style={{ width: 90 }}
              body={renderTaskType}
            />
          </TreeTable>
        )}
      </FlatHeaderTablePanel>
    </Section>
  )
}

export default TaskList
