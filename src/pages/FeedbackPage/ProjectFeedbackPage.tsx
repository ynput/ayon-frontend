import { useMemo } from 'react'
import { Section } from '@ynput/ayon-react-components'
import { Splitter, SplitterPanel } from 'primereact/splitter'
import {
  Slicer,
  SLICER_PAGES_CONFIG,
  useSlicerContext,
  useSlicerSplitter,
} from '@shared/containers/Slicer'
import Feedback, { type FeedbackSliceArgs } from './Feedback'
import { getSelectedIds } from './feedbackHelpers'

// the slicer argument each slice type narrows the comments by
const SLICE_ARGS: Record<string, keyof FeedbackSliceArgs> = {
  hierarchy: 'folderIds',
  author: 'authors',
  status: 'entityStatuses',
  taskType: 'taskTypes',
  productType: 'productTypes',
}

interface ProjectFeedbackPageProps {
  projectName: string
}

const ProjectFeedbackPage = ({ projectName }: ProjectFeedbackPageProps) => {
  const { sliceType, rowSelection, isViewSyncPending } = useSlicerContext()
  const [slicerSize, handleResizeEnd] = useSlicerSplitter()

  const projectNames = useMemo(() => [projectName], [projectName])
  const sliceArgs = useMemo<FeedbackSliceArgs>(() => {
    const arg = SLICE_ARGS[sliceType]
    const ids = getSelectedIds(rowSelection)
    return arg && ids ? { [arg]: ids } : {}
  }, [sliceType, rowSelection])

  return (
    <main style={{ gap: 4 }}>
      <Splitter
        layout="horizontal"
        style={{ width: '100%', height: '100%' }}
        onResizeEnd={handleResizeEnd}
      >
        <SplitterPanel size={slicerSize[0]} style={{ overflow: 'hidden' }}>
          <Section wrap>
            <Slicer sliceFields={SLICER_PAGES_CONFIG.feedback.fields} />
          </Section>
        </SplitterPanel>
        <SplitterPanel size={slicerSize[1]} style={{ overflow: 'hidden' }}>
          <Feedback
            projectNames={projectNames}
            sliceArgs={sliceArgs}
            isLoading={isViewSyncPending}
          />
        </SplitterPanel>
      </Splitter>
    </main>
  )
}

export default ProjectFeedbackPage
