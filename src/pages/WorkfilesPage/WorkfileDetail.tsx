import { Panel, Section } from '@ynput/ayon-react-components'
import NoEntityFound from '@components/NoEntityFound'
import { useAppSelector } from '@state/store'
import { useProjectContext } from '@shared/context'
import { useFocusedTasksWorkfiles } from './useFocusedTasksWorkfiles'
import { lazyComponent } from '@shared/util'

// with the first workfile picked: it brings the description editor
const WorkfileDetailsPanel = lazyComponent(() =>
  import('./WorkfileDetailsPanel').then((m) => m.default),
)

const WorkfileDetail = () => {
  const { projectName } = useProjectContext()
  const [workfileId] = useAppSelector((state) => state.context.focused.workfiles)
  const taskIds = useAppSelector((state) => state.context.focused.tasks)

  // the prompt stays muted while there is no workfile to pick
  const { data: taskWorkfiles = [], isFetching } = useFocusedTasksWorkfiles()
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
