import { useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@state/store'
import { toast } from 'react-toastify'
import { Section } from '@ynput/ayon-react-components'
import { useGetWorkfileListQuery, type Workfile } from '@queries/getWorkfiles'
import { useGetTasksQuery } from '@queries/getTasks'
import { useDeleteWorkfileMutation } from '@queries/workfiles/deleteWorkfile'
import { useGetAllProjectUsersAsAssigneeQuery, type Assignees } from '@shared/api'
import { DetailsDialog } from '@shared/components'
import { useProjectContext } from '@shared/context'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { confirmDelete, getRequestErrorString } from '@shared/util'
import NoEntityFound from '@components/NoEntityFound'
import type { FilterFieldType } from '@shared/components/SearchFilter/useBuildFilterOptions'
import {
  getAttribFilterValues,
  hasFolderFilter,
  matchesFolderFilter,
} from '@shared/containers/Slicer/util/hierarchyFilter'
import ListPane, { type ListFilterProps } from '@containers/ListPane'
import { setFocusedWorkfiles } from '@state/context'
import { getPairingColor } from '@/helpers/getPairingColor'
import { WorkfileUsers } from './WorkfileUsers'

const NOT_EXPANDED = {}

const FILTER_TYPES: FilterFieldType[] = ['author', 'tags', 'attributes']
const FILTER_TYPES_WITH_STATUS: FilterFieldType[] = ['status', ...FILTER_TYPES]

const getWorkfileFilterValues = (workfile: Workfile) => ({
  status: workfile.status,
  author: workfile.createdBy,
  tags: workfile.tags,
  ...getAttribFilterValues(workfile.attrib),
})

// the author's full name, as the row shows it, and the user name
const getAuthorSearchText = (author: string | undefined, users: Assignees) =>
  [users.find(({ name }) => name === author)?.fullName, author].filter(Boolean).join(' ')

const NO_WORKFILES: Workfile[] = []

const WorkfileList = ({ filter, onFilterChange }: ListFilterProps) => {
  const dispatch = useAppDispatch()
  const folderIds = useAppSelector((state) => state.context.focused.folders)
  const taskIds = useAppSelector((state) => state.context.focused.tasks)
  const pairing = useAppSelector((state) => state.context.pairing)
  const projectName = useAppSelector((state) => state.project.name)
  const focusedWorkfiles = useAppSelector((state) => state.context.focused.workfiles)
  const userName = useAppSelector((state) => state.user.name)
  // the default statuses are not for workfiles
  const { statuses = [] } = useProjectContext()
  const hasStatuses = statuses.some((status) => status.scope?.includes('workfile'))
  const [showDetail, setShowDetail] = useState(false)
  const [search, setSearch] = useState<string>()

  const {
    data: workfiles = NO_WORKFILES,
    isLoading,
    isError,
    error,
  } = useGetWorkfileListQuery({ projectName, taskIds }, { skip: !taskIds.length })
  const data = useMemo(
    () =>
      hasFolderFilter(filter)
        ? workfiles.filter((workfile) =>
            matchesFolderFilter(filter, getWorkfileFilterValues(workfile)),
          )
        : workfiles,
    [workfiles, filter],
  )
  const filterRows = useMemo(() => workfiles.map((workfile) => ({ data: workfile })), [workfiles])

  // the task list's query with the same args, so it comes from the cache:
  // the prompt stays muted while there is no task to pick
  const { data: folderTasks = [], isFetching: isFetchingTasks } = useGetTasksQuery(
    { projectName, folderIds, userName },
    { skip: !folderIds.length },
  )
  const noTasksToPick = !folderIds.length || (!isFetchingTasks && !folderTasks.length)

  const { data: users = [] } = useGetAllProjectUsersAsAssigneeQuery(
    { projectName },
    { skip: !projectName },
  )

  const [deleteWorkfile] = useDeleteWorkfileMutation()

  const rows = useMemo<SimpleTableRow[]>(
    () =>
      data.map((workfile) => ({
        id: workfile.id,
        name: workfile.name,
        label: workfile.name,
        searchText: getAuthorSearchText(workfile.createdBy, users),
        icon: 'engineering',
        iconColor: getPairingColor(pairing, workfile.taskId),
        endContent: (
          <WorkfileUsers
            users={users}
            createdBy={workfile.createdBy}
            createdAt={workfile.createdAt}
            updatedBy={workfile.updatedBy}
            updatedAt={workfile.updatedAt}
            style={{ width: 120, flexShrink: 0 }}
          />
        ),
        subRows: [],
        data: { id: workfile.id, path: workfile.path },
      })),
    [data, pairing, users],
  )

  const selectWorkfiles = (ids: string[]) => dispatch(setFocusedWorkfiles(ids))

  const handleDeleteWorkfile = (workfile: SimpleTableRow) => {
    confirmDelete({
      label: workfile.name,
      accept: async () => {
        try {
          await deleteWorkfile({
            projectName,
            workfileId: workfile.id,
          }).unwrap()
          selectWorkfiles([])
        } catch {
          toast.error('Error deleting workfile')
        }
      },
    })
  }

  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { rowId, row }) => {
    // the menu acts on the selected workfile
    if (!focusedWorkfiles?.includes(rowId)) selectWorkfiles([rowId])

    return [
      {
        label: 'Workfile detail',
        command: () => setShowDetail(true),
        icon: 'database',
      },
      {
        label: 'Delete file',
        icon: 'delete',
        command: () => handleDeleteWorkfile(row.original),
        danger: true,
      },
    ]
  }

  const isEmpty = !taskIds.length || (!isLoading && !isError && !workfiles.length)

  return (
    <Section>
      <ListPane
        title="Workfiles"
        subject="workfiles"
        projectName={projectName}
        search={search}
        onSearch={setSearch}
        scope="workfile"
        filterTypes={hasStatuses ? FILTER_TYPES_WITH_STATUS : FILTER_TYPES}
        filterRows={filterRows}
        filter={filter}
        onFilterChange={onFilterChange}
        noMatches={!isEmpty && !isLoading && !isError && !data.length}
      >
        {isEmpty ? (
          <NoEntityFound
            type="workfile"
            label={!taskIds.length ? 'Select a task to see its workfiles' : undefined}
            muted={noTasksToPick}
          />
        ) : (
          <SimpleTableProvider
            // the details show the first one
            rowSelection={focusedWorkfiles?.[0] ? { [focusedWorkfiles[0]]: true } : {}}
            onRowSelectionChange={(selection) => selectWorkfiles(Object.keys(selection))}
            expanded={NOT_EXPANDED}
          >
            <SimpleTable
              data={rows}
              isLoading={isLoading}
              error={isError ? getRequestErrorString(error) : undefined}
              globalFilter={search}
              emptyMessage="No workfiles found"
              isMultiSelect={false}
              enableClickToDeselect={false}
              rowContextMenuBuilders={[getMenuItems]}
            >
              {(props, row) => (
                <SimpleTableCellTemplate
                  {...props}
                  pt={{ text: { title: row.original.data.path } }}
                />
              )}
            </SimpleTable>
          </SimpleTableProvider>
        )}
      </ListPane>
      <DetailsDialog
        projectName={projectName ?? undefined}
        entityType={'workfile'}
        entityIds={focusedWorkfiles}
        visible={!!showDetail}
        onHide={() => setShowDetail(false)}
      />
    </Section>
  )
}

export default WorkfileList
