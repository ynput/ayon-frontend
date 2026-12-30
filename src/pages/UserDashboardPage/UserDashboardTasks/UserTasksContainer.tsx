import type { ProjectModelWithProducts } from '@shared/context'
import { useAppDispatch, useAppSelector } from '@state/store'
import {
  type KanbanProjectUserNode,
  useGetKanbanProjectUsersQuery,
  useGetKanbanQuery,
  useGetAttributeConfigQuery,
} from '@shared/api'
import {
  LazyDetailsPanel as DetailsPanel,
  LazyDetailsPanelSlideOut as DetailsPanelSlideOut,
} from '@shared/containers/DetailsPanel/LazyDetailsPanel'
import { filterProjectStatuses } from '@shared/hooks'
import { getPriorityOptions } from '@shared/util'
import { useScopedDetailsPanel } from '@shared/context'
import { EmptyPlaceholder } from '@shared/components'
import { parseProjectFolderRowId } from '@shared/containers/ProjectsTable'

import UserDashboardKanBan from './UserDashboardKanBan'
import { useEffect, useMemo } from 'react'
import { onAssigneesChanged, onTaskSelected } from '@state/dashboard'
import { SplitterPanel } from '@shared/components/Splitter'
import { getIntersectionFields, getMergedFields } from '../util'
import transformKanbanTasks from './transformKanbanTasks'
import clsx from 'clsx'
import { openViewer, type ViewerState } from '@state/viewer'
import RelatedTasksModule from './RelatedTasks'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import { EntityListsContextBoundary } from '@pages/ProjectListsPage/context'

interface UserTasksContainerProps {
  projectsInfo?: Record<string, ProjectModelWithProducts>
  isLoadingInfo?: boolean
}

const UserTasksContainer = ({ projectsInfo = {}, isLoadingInfo }: UserTasksContainerProps) => {
  const dispatch = useAppDispatch()
  const selectedProjects = useAppSelector((state) => state.dashboard.selectedProjects)
  // Filter out folder IDs - only actual project names should be used for API queries
  const selectedProjectNames = useMemo(
    () => selectedProjects.filter((id: string) => !parseProjectFolderRowId(id)),
    [selectedProjects],
  )
  const { isOpen, setOpen } = useScopedDetailsPanel('dashboard')

  const user = useAppSelector((state) => state.user)
  const assigneesState = useAppSelector((state) => state.dashboard.tasks.assignees)
  const assigneesFilter = useAppSelector((state) => state.dashboard.tasks.assigneesFilter)
  const handleOpenViewer = (args: Partial<ViewerState>) => dispatch(openViewer(args))

  let assignees: string[] = []
  switch (assigneesFilter) {
    case 'me':
      assignees = [user.name]
      break
    case 'all':
      assignees = []
      break
    case 'users':
      assignees = assigneesState
      break
    default:
      break
  }

  const selectedTasks: string[] = useAppSelector((state) => state.dashboard.tasks.selected) || []
  const taskTypes = useAppSelector((state) => state.dashboard.tasks.types) || []

  // once user is loaded, set assignees to user
  useEffect(() => {
    if (!assigneesState) {
      dispatch(onAssigneesChanged([user.name]))
    }
  }, [user.name])

  const taskFields = {
    status: { plural: 'statuses', isEditable: true },
    taskType: { plural: 'taskTypes', isEditable: true },
    folderType: { plural: 'folderTypes', isEditable: false },
  }

  //  get kanban tasks for all projects by assigned user (me)
  const {
    data: tasks = [],
    isFetching: isLoadingTasks,
    isError,
    error,
  } = useGetKanbanQuery(
    { assignees: assignees, projects: selectedProjectNames },
    { skip: !assignees.length || !selectedProjectNames?.length },
  )

  // get priority attribute so we know the colors and icons for each priority
  const { data: priorityAttrib } = useGetAttributeConfigQuery({ attributeName: 'priority' })
  const priorities = getPriorityOptions(priorityAttrib, 'task') || []

  // add extra fields to tasks like: icons, thumbnailUrl, shortPath
  const transformedTasks = useMemo(
    () => transformKanbanTasks(tasks, { projectsInfo, isLoadingTasks, priorities }),
    [tasks, projectsInfo, priorities, isLoadingTasks],
  )

  const selectedTasksData = useMemo(
    () => transformedTasks.filter((task) => selectedTasks.includes(task.id)),
    [selectedTasks, transformedTasks],
  )

  const isPanelOpen = selectedTasksData.length > 0 && isOpen

  // for selected tasks, get flat list of projects
  const selectedTasksProjects = useMemo(
    () => [...new Set(selectedTasksData.map((t) => t.projectName))],
    [selectedTasks, selectedTasksData],
  )

  // we need to get the intersection of all the statuses of the projects for the selected tasks
  // this means that if we have 2 tasks from 2 different projects, we need to get the intersection of the statuses of those 2 projects
  //  and it prevents us from showing statuses that are not available for the selected tasks
  const statusesOptions = useMemo(
    () => getMergedFields(projectsInfo, 'statuses'),
    [projectsInfo, isLoadingInfo],
  )

  const scopedStatusesOptions = useMemo(
    () => filterProjectStatuses(statusesOptions, ['task']),
    [statusesOptions, isLoadingInfo],
  )

  const statusesIntersection = useMemo(
    () => getIntersectionFields(projectsInfo, 'statuses', selectedTasksProjects),
    [projectsInfo, selectedTasksProjects],
  )

  const disabledStatuses = useMemo(
    () =>
      scopedStatusesOptions
        .filter((s) => !statusesIntersection.some((s2) => s2.name === s.name))
        .map((s) => s.name),
    [projectsInfo, selectedTasksProjects, scopedStatusesOptions],
  )

  // find the intersection of all the tags of the projects for the selected tasks
  const tagsOptions = useMemo(
    () => getIntersectionFields(projectsInfo, 'tags', selectedTasksProjects),
    [projectsInfo, selectedTasksProjects],
  )

  const { data: projectUsers = [], isLoading: isLoadingProjectUsers } =
    useGetKanbanProjectUsersQuery(
      { projects: selectedProjectNames },
      { skip: !selectedProjectNames?.length },
    )

  // for selected projects, make sure user is on all
  const [activeProjectUsers, disabledProjectUsers] = useMemo(() => {
    if (!selectedTasksProjects?.length) return [projectUsers, []]
    return projectUsers.reduce<[KanbanProjectUserNode[], KanbanProjectUserNode[]]>(
      (acc, user) => {
        if (selectedTasksProjects.every((p) => user.projects?.includes(p))) {
          acc[0].push(user)
        } else {
          acc[1].push(user)
        }
        return acc
      },
      [[], []],
    )
  }, [selectedTasksProjects, projectUsers])

  // when there is a task open in the panel through the uri, try to select the task
  const handleUri = (entity: { id?: string; entityType?: string }) => {
    // check entity is a task
    if (entity?.entityType !== 'task') return
    // check entity id is in tasks
    const task = transformedTasks.find((t) => t.id === entity.id)
    if (task) {
      // select the task
      dispatch(
        onTaskSelected({
          ids: [task.id],
          types: [task.taskType],
          data: [
            {
              id: task.id,
              projectName: task.projectName,
              taskType: task.taskType,
              name: task.name,
            },
          ],
        }),
      )
      // open the panel
      setOpen(true)
    }
  }

  const handlePanelClose = () => {
    setOpen(false)
  }

  const isLoadingAll = isLoadingInfo || isLoadingTasks
  const detailsMinWidth = 533
  const detailsMaxWidth = '40vw'
  const detailsMaxMaxWidth = 700

  if (isError) return <EmptyPlaceholder error={error} />

  return (
    <DetailsPanelSplitter
      layout="horizontal"
      style={{
        height: '100%',
        zIndex: 10,
        overflow: 'hidden',
        width: '100%',
        gap: 0,
        marginLeft: -8,
      }}
      stateKey="user-dashboard-tasks"
      className="dashboard-tasks"
      gutterSize={6}
    >
      <SplitterPanel
        style={{
          height: '100%',
          zIndex: 10,
          padding: 0,
          overflow: 'hidden',
          marginRight: -6,

          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
        size={4}
      >
        <UserDashboardKanBan
          tasks={transformedTasks}
          isLoading={isLoadingAll}
          projectsInfo={projectsInfo}
          taskFields={taskFields}
          statusesOptions={scopedStatusesOptions}
          disabledStatuses={disabledStatuses}
          disabledProjectUsers={disabledProjectUsers}
          priorities={priorities}
          projectUsers={projectUsers}
          isLoadingProjectUsers={isLoadingProjectUsers}
        />
        <RelatedTasksModule
          isPanelOpen={isPanelOpen}
          projectsInfo={projectsInfo}
          priorities={priorities}
          onOpenViewer={handleOpenViewer}
          outsideSelection={selectedTasks}
        />
      </SplitterPanel>

      <SplitterPanel
        size={1}
        className={clsx('details-panel-splitter', 'details')}
        style={{
          maxWidth: `clamp(${detailsMinWidth}px, ${detailsMaxWidth}, ${detailsMaxMaxWidth}px)`,
          minWidth: detailsMinWidth,
        }}
      >
        {/* Lists are project-scoped — only resolve a context when the selection is in
            exactly one project. Multi-project selections fall through with no context,
            which hides "Add to list" in the more-menu (correct: you cannot add a task
            from project B to a list in project A). */}
        <EntityListsContextBoundary
          projectName={selectedTasksProjects?.length === 1 ? selectedTasksProjects[0] : undefined}
        >
          {(entityListsContext) => (
            <>
              <DetailsPanel
                isOpen={isPanelOpen}
                onClose={handlePanelClose}
                entitiesData={selectedTasksData}
                disabledStatuses={disabledStatuses}
                tagsOptions={tagsOptions}
                projectUsers={projectUsers}
                activeProjectUsers={activeProjectUsers}
                disabledProjectUsers={disabledProjectUsers}
                projectsInfo={projectsInfo}
                projectNames={selectedTasksProjects}
                entityType="task"
                entitySubTypes={taskTypes}
                scope="dashboard"
                entityListsContext={entityListsContext}
                onOpenViewer={handleOpenViewer}
                onUriOpen={handleUri}
              />
              <DetailsPanelSlideOut
                entityListsContext={entityListsContext}
                projectsInfo={projectsInfo}
                scope="dashboard"
              />
            </>
          )}
        </EntityListsContextBoundary>
      </SplitterPanel>
    </DetailsPanelSplitter>
  )
}

export default UserTasksContainer
