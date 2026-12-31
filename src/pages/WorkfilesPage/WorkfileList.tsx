import { useMemo, useState } from 'react'
import { useAppDispatch, useAppSelector } from '@state/store'
import { Section } from '@ynput/ayon-react-components'
import type { Workfile } from '@queries/getWorkfiles'
import useFocusedFoldersTasks from '@hooks/useFocusedFoldersTasks'
import { useGetAllProjectUsersAsAssigneeQuery, type Assignees } from '@shared/api'
import { useEntityActionsMenuItems } from '@shared/containers/Actions'
import { DetailsDialog } from '@shared/components'
import { useProjectContext } from '@shared/context'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { getRequestErrorString } from '@shared/util'
import NoEntityFound from '@components/NoEntityFound'
import type { FilterFieldType } from '@shared/components/SearchFilter/useBuildFilterOptions'
import {
  getAttribFilterValues,
  hasFolderFilter,
  matchesFolderFilter,
} from '@shared/containers/Slicer/util/hierarchyFilter'
import { FilterPane, useScopeAttributes, type ListFilterProps } from '@shared/containers/RowsFilter'
import { setFocusedWorkfiles } from '@state/context'
import { getPairingColor } from '@/helpers/getPairingColor'
import { useFocusedTasksWorkfiles } from './useFocusedTasksWorkfiles'
import { useDeleteWorkfile } from './useDeleteWorkfile'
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
  // the default statuses are not for workfiles
  const { statuses = [] } = useProjectContext()
  const hasStatuses = statuses.some((status) => status.scope?.includes('workfile'))
  const [showDetail, setShowDetail] = useState(false)
  const [search, setSearch] = useState<string>()

  const { data: workfiles = NO_WORKFILES, isLoading, isError, error } = useFocusedTasksWorkfiles()
  const data = useMemo(
    () =>
      hasFolderFilter(filter)
        ? workfiles.filter((workfile) =>
            matchesFolderFilter(filter, getWorkfileFilterValues(workfile)),
          )
        : workfiles,
    [workfiles, filter],
  )
  const attributes = useScopeAttributes('workfile')
  const filterRows = useMemo(() => workfiles.map((workfile) => ({ data: workfile })), [workfiles])

  // the prompt stays muted while there is no task to pick
  const { data: folderTasks = [], isFetching: isFetchingTasks } = useFocusedFoldersTasks()
  const noTasksToPick = !folderIds.length || (!isFetchingTasks && !folderTasks.length)

  const { data: users = [] } = useGetAllProjectUsersAsAssigneeQuery(
    { projectName },
    { skip: !projectName },
  )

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

  const deleteWorkfile = useDeleteWorkfile(projectName)

  const buildActionsItems = useEntityActionsMenuItems()
  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { rowId, row }) => {
    // the menu acts on the selected workfile
    if (!focusedWorkfiles?.includes(rowId)) selectWorkfiles([rowId])

    return [
      {
        label: 'Workfile detail',
        command: () => setShowDetail(true),
        icon: 'database',
      },
      ...buildActionsItems([{ id: rowId, projectName: projectName ?? '', entityType: 'workfile' }]),
      {
        label: 'Delete file',
        icon: 'delete',
        command: () => deleteWorkfile(row.original),
        danger: true,
      },
    ]
  }

  const isEmpty = !taskIds.length || (!isLoading && !isError && !workfiles.length)

  return (
    <Section>
      <FilterPane
        title="Workfiles"
        subject="workfiles"
        projectName={projectName ?? ''}
        search={search}
        onSearch={setSearch}
        searchPasteList
        scope="workfile"
        filterTypes={hasStatuses ? FILTER_TYPES_WITH_STATUS : FILTER_TYPES}
        filterRows={filterRows}
        attributes={attributes}
        filter={filter}
        onFilterChange={onFilterChange}
        noMatches={
          !isEmpty && !isLoading && !isError && !data.length && 'No workfiles match the filter'
        }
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
      </FilterPane>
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
