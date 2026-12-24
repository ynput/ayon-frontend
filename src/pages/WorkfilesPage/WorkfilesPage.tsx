import { Section } from '@ynput/ayon-react-components'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { useSlicerSplitter } from '@shared/containers/Slicer'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import FolderSlicer from '@containers/FolderSlicer'
import FolderDetailsPanel from '@containers/FolderDetailsPanel'
import TaskList from '@containers/TaskList'
import WorkfileList from './WorkfileList'
import WorkfileDetail from './WorkfileDetail'

const WorkfilesPage = () => {
  const [slicerSize, handleResizeEnd] = useSlicerSplitter()

  return (
    <main>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        onResizeEnd={handleResizeEnd}
      >
        <SplitterPanel size={slicerSize[0]} style={{ overflow: 'hidden' }}>
          <Section wrap>
            <FolderSlicer />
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
