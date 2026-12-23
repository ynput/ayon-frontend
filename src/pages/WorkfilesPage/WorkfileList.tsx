import { useMemo, useState, type CSSProperties } from 'react'
import { useAppDispatch, useAppSelector } from '@state/store'
import { toast } from 'react-toastify'
import { Section } from '@ynput/ayon-react-components'
import { useGetWorkfileListQuery } from '@queries/getWorkfiles'
import { useGetTasksQuery } from '@queries/getTasks'
import { useDeleteWorkfileMutation } from '@queries/workfiles/deleteWorkfile'
import { useGetAllProjectUsersAsAssigneeQuery } from '@shared/api'
import { DetailsDialog } from '@shared/components'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { confirmDelete, getRequestErrorString } from '@shared/util'
import NoEntityFound from '@components/NoEntityFound'
import { PanelTitle } from '@containers/PanelTitle.styled'
import { setFocusedWorkfiles } from '@state/context'
import { getPairingColor } from '@/helpers/getPairingColor'
import { WorkfileUsers } from './WorkfileUsers'

const NOT_EXPANDED = {}

// the fields getWorkfiles asks for
interface Workfile {
  id: string
  taskId: string
  name: string
  path: string
  createdAt: string
  updatedAt: string
  createdBy?: string
  updatedBy?: string
}

const WorkfileList = ({ style }: { style?: CSSProperties }) => {
  const dispatch = useAppDispatch()
  const folderIds = useAppSelector((state) => state.context.focused.folders)
  const focusedTasks = useAppSelector((state) => state.context.focused.tasks)
  // a group in the task list has no id
  const taskIds = useMemo(() => focusedTasks.filter(Boolean), [focusedTasks])
  const pairing = useAppSelector((state) => state.context.pairing)
  const projectName = useAppSelector((state) => state.project.name)
  const focusedWorkfiles: string[] = useAppSelector((state) => state.context.focused.workfiles)
  const userName = useAppSelector((state) => state.user.name)
  const [showDetail, setShowDetail] = useState(false)

  const {
    data: workfiles = [],
    isLoading,
    isError,
    error,
  } = useGetWorkfileListQuery({ projectName, taskIds }, { skip: !taskIds.length })
  const data: Workfile[] = workfiles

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

  const isEmpty = !taskIds.length || (!isLoading && !isError && !data.length)

  return (
    <Section style={style}>
      <Container>
        <PanelTitle>Workfiles</PanelTitle>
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
      </Container>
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
