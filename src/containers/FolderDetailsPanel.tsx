import { useDetailsPanelContext, useProjectContext } from '@shared/context'
import { AddonDetailsPanel } from '@/remote/AddonDetailsPanel'

const noop = () => {}

// "Show details" of a folder in the slicer. The panel reads the folder from its context and clears
// it on close: ids given here would replace the context's.
const FolderDetailsPanel = () => {
  const { projectName } = useProjectContext()
  const { entities } = useDetailsPanelContext()
  if (!entities) return null

  return (
    <AddonDetailsPanel
      projectName={projectName}
      entityType={entities.entityType}
      entityIds={[]}
      onClose={noop}
    />
  )
}

export default FolderDetailsPanel
