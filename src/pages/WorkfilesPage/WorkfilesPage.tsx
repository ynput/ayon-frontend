import { useEffect, useMemo } from 'react'
import { isEqual } from 'lodash'
import { Section } from '@ynput/ayon-react-components'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { Slicer, SLICER_PAGES_CONFIG, useSlicerSplitter } from '@shared/containers/Slicer'
import { useSlicerContext } from '@shared/containers/Slicer/context/slicer'
import { useDetailsPanelContext, useProjectContext } from '@shared/context'
import { useAppDispatch, useAppSelector } from '@state/store'
import { setFocusedFolders } from '@state/context'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import TaskList from '@containers/taskList'
import { AddonDetailsPanel } from '@/remote/AddonDetailsPanel'
import WorkfileList from './WorkfileList'
import WorkfileDetail from './WorkfileDetail'

// the task and workfile lists read the folders from the store
const useSlicerFoldersInStore = () => {
  const dispatch = useAppDispatch()
  const { rowSelection } = useSlicerContext()
  const focusedFolders = useAppSelector((state) => state.context.focused.folders)

  const folderIds = useMemo(
    () => Object.keys(rowSelection).filter((id) => rowSelection[id]),
    [rowSelection],
  )

  // also when only the store changes: loading the project clears its folders
  useEffect(() => {
    // the same folders again would clear the selected tasks
    if (isEqual(folderIds, focusedFolders)) return
    dispatch(setFocusedFolders({ ids: folderIds, subTypes: [] }))
  }, [folderIds, focusedFolders, dispatch])
}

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

const WorkfilesPage = () => {
  const [slicerSize, handleResizeEnd] = useSlicerSplitter()
  useSlicerFoldersInStore()

  return (
    <main>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        onResizeEnd={handleResizeEnd}
      >
        <SplitterPanel size={slicerSize[0]} style={{ overflow: 'hidden' }}>
          <Section wrap>
            <Slicer sliceFields={SLICER_PAGES_CONFIG.workfiles.fields} />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={slicerSize[1]} style={{ overflow: 'hidden' }}>
          <DetailsPanelSplitter
            layout="horizontal"
            stateKey="workfiles-splitter-details"
            stateStorage="local"
            style={{ width: '100%', height: '100%' }}
          >
            <SplitterPanel size={70} style={{ overflow: 'hidden' }}>
              <Section
                wrap
                direction="row"
                style={{ height: '100%', alignItems: 'stretch', gap: 'var(--base-gap-small)' }}
              >
                <TaskList style={{ flex: 0.75, minWidth: 200, maxWidth: 500 }} autoSelect />
                <WorkfileList style={{ flex: 1, minWidth: 250 }} />
                <WorkfileDetail style={{ flex: 1.5, overflow: 'hidden', maxWidth: 500 }} />
              </Section>
            </SplitterPanel>
            <SplitterPanel size={30} className="details" style={{ zIndex: 300, minWidth: 300 }}>
              <FolderDetailsPanel />
            </SplitterPanel>
          </DetailsPanelSplitter>
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default WorkfilesPage
