import { Panel, Section } from '@ynput/ayon-react-components'
import NoEntityFound from '@components/NoEntityFound'
import { useAppSelector } from '@state/store'
import { useGetWorkfileListQuery } from '@queries/getWorkfiles'
import { useProjectContext } from '@shared/context'
import WorkfileDetailsPanel from './WorkfileDetailsPanel'

const WorkfileDetail = () => {
  const { projectName } = useProjectContext()
  const [workfileId] = useAppSelector((state) => state.context.focused.workfiles)
  const taskIds = useAppSelector((state) => state.context.focused.tasks)

  // the workfile list's query with the same args, so it comes from the cache:
  // the prompt stays muted while there is no workfile to pick
  const { data: taskWorkfiles = [], isFetching } = useGetWorkfileListQuery(
    { projectName, taskIds },
    { skip: !taskIds.length },
  )
  const noWorkfilesToPick = !taskIds.length || (!isFetching && !taskWorkfiles.length)

  return (
    <Section style={{ minWidth: 0 }}>
      {workfileId ? (
        <WorkfileDetailsPanel projectName={projectName} workfileId={workfileId} />
      ) : (
        <Panel style={{ flex: 1, position: 'relative' }}>
          <NoEntityFound
            type="workfile"
            label="Select a workfile to see its details"
            muted={noWorkfilesToPick}
          />
        </Panel>
      )}
    </Section>
  )
}

export default WorkfileDetail
