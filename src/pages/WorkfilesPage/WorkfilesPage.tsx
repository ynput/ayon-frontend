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
              <Splitter
                layout="horizontal"
                stateKey="workfiles-splitter-lists"
                stateStorage="local"
                style={{ width: '100%', height: '100%' }}
              >
                <SplitterPanel size={25} style={{ display: 'flex', minWidth: 150 }}>
                  <TaskList autoSelect />
                </SplitterPanel>
                <SplitterPanel size={40} style={{ display: 'flex', minWidth: 200 }}>
                  <WorkfileList />
                </SplitterPanel>
                <SplitterPanel size={35} style={{ display: 'flex', minWidth: 250 }}>
                  <WorkfileDetail />
                </SplitterPanel>
              </Splitter>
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
