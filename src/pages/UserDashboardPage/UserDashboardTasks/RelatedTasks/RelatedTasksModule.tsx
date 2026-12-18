import { EnumItem, ProjectModel } from '@shared/api'
import { useAppSelector } from '@state/store'
import { FC, useEffect, useState } from 'react'
import { useDetailsPanelContext } from '@shared/context'
import { ViewerState } from '@state/viewer'
import { useUserDashboardContext } from '@pages/UserDashboardPage/context/user-dashboard'

interface RelatedTasksModuleProps {
  isPanelOpen: boolean
  projectsInfo?: Record<string, ProjectModel>
  priorities?: EnumItem[]
  onOpenViewer?: (state: Partial<ViewerState>) => void
  outsideSelection?: string[]
}

export const RelatedTasksModule: FC<RelatedTasksModuleProps> = ({
  isPanelOpen,
  projectsInfo,
  priorities,
  onOpenViewer,
  outsideSelection = [],
}) => {
  const viewerOpen = useAppSelector((state) => state.viewer.isOpen)
  const viewerTaskId = useAppSelector((state) => state.viewer.taskId)
  const taskData = useAppSelector((state) => state.dashboard.tasks.selectedData)
  const { entities, setEntities, setPanelOpen } = useDetailsPanelContext()
  const { RelatedTasks } = useUserDashboardContext()

  const handleOpenViewer = (taskId: string, projectName: string) => {
    // first check that a related task has focus
    const containerClassName = 'related-tasks'
    const cardClassName = 'entity-card'

    const activeElement = document.activeElement as HTMLElement
    const isRelatedTasksFocused =
      activeElement?.closest(`.${containerClassName}`) &&
      activeElement?.closest(`.${cardClassName}`)

    if (!isRelatedTasksFocused) return

    onOpenViewer?.({
      isOpen: true,
      projectName,
      taskId,
      quickView: true,
    })
  }

  const handleSelectRelatedTasks = (
    tasks: { id: string; taskType: string }[],
    projectName: string,
  ) => {
    const selectedTasks = tasks.map((t) => t.id)

    // in the viewer only switch its task: the page panel would fight the viewer's panel over the URL params
    if (viewerOpen) {
      const lastSelectedTask = selectedTasks[selectedTasks.length - 1]
      if (lastSelectedTask) handleOpenViewer(lastSelectedTask, projectName)
      return
    }

    setEntities({
      entityType: 'task',
      entitySubTypes: [...new Set(tasks.map((task) => task.taskType))],
      entities: [...selectedTasks.map((id) => ({ id: id, projectName }))],
    })
    setPanelOpen('dashboard', true)
  }

  // when the taskData changes, clear the entities in the details panel
  useEffect(() => {
    if (isPanelOpen) {
      setEntities(null)
    }
  }, [taskData, isPanelOpen])

  // powerpack RelatedTasks queries `#viewer-dialog .grid` during render, so re-render when that node mounts or is replaced
  const [, setViewerPortalEl] = useState<Element | null>(null)
  useEffect(() => {
    if (!viewerOpen) return
    const sync = () => setViewerPortalEl(document.querySelector('#viewer-dialog .grid'))
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [viewerOpen])

  // check if we can show in the viewer dialog
  const viewerNotATask = viewerOpen && !viewerTaskId
  if (viewerNotATask) return null

  const selectedIds = viewerOpen
    ? [viewerTaskId!]
    : entities?.entities?.length
    ? entities?.entities.map((e) => e.id) || []
    : outsideSelection

  // use powerpack RelatedTasks module
  return (
    <RelatedTasks
      {...{ isPanelOpen, projectsInfo, priorities, taskData: taskData[0], viewerOpen }}
      isPanelOpen={isPanelOpen || !!entities}
      selectedTasks={selectedIds}
      onSelectTasks={handleSelectRelatedTasks}
      onOpenViewer={handleOpenViewer}
    />
  )
}
