import { useMemo, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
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
} from '@shared/containers/SimpleTable'
import { confirmDelete, getRequestErrorString } from '@shared/util'
import NoEntityFound from '@components/NoEntityFound'
import { PanelTitle } from '@containers/PanelTitle.styled'
import { setFocusedWorkfiles } from '@state/context'
import { getPairingColor } from '@/helpers/getPairingColor'
import { WorkfileUsers } from './WorkfileUsers'

const NOT_EXPANDED = {}

const WorkfileList = ({ style }) => {
  const dispatch = useDispatch()
  const folderIds = useSelector((state) => state.context.focused.folders)
  const focusedTasks = useSelector((state) => state.context.focused.tasks)
  // a group in the task list has no id
  const taskIds = useMemo(() => focusedTasks.filter(Boolean), [focusedTasks])
  const pairing = useSelector((state) => state.context.pairing)
  const projectName = useSelector((state) => state.project.name)
  const focusedWorkfiles = useSelector((state) => state.context.focused.workfiles)
  const userName = useSelector((state) => state.user.name)
  const [showDetail, setShowDetail] = useState(false)

  const {
    data = [],
    isLoading,
    isError,
    error,
  } = useGetWorkfileListQuery({ projectName, taskIds }, { skip: !taskIds.length })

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

  const rows = useMemo(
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

  const selectWorkfiles = (ids) => dispatch(setFocusedWorkfiles(ids))

  const handleDeleteWorkfile = (workfile) => {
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

  const getMenuItems = (_e, { rowId, row }) => {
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
        projectName={projectName}
        entityType={'workfile'}
        entityIds={focusedWorkfiles}
        visible={!!showDetail}
        onHide={() => setShowDetail(false)}
      />
    </Section>
  )
}

export default WorkfileList
