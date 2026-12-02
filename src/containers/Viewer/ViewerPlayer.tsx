import VideoPlayer from '@containers/VideoPlayer'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import { Button } from '@ynput/ayon-react-components'
import { ReviewableResponse } from '@shared/api'

interface ViewerPlayerProps {
  projectName: string
  reviewable: ReviewableResponse
  selectedVersionId?: string
  onUpload: () => void
  autoplay: boolean
  onPlay: () => void
}

const ViewerPlayer = ({
  projectName,
  reviewable,
  onUpload,
  autoplay,
  onPlay,
}: ViewerPlayerProps) => {
  if (!reviewable)
    return (
      <EmptyPlaceholder icon="hide_image" message="This version has no reviewable content">
        <Button icon="add" onClick={onUpload}>
          Upload reviewable
        </Button>
      </EmptyPlaceholder>
    )

  // mediaInfo can be empty for files ffprobe can't read
  const { frameRate, width, height } = reviewable.mediaInfo || {}
  if (!frameRate || !width || !height)
    return <EmptyPlaceholder icon="hide_image" message="This file format is not supported yet" />

  const videoSrc = `/api/projects/${projectName}/files/${reviewable.fileId}`

  return (
    <VideoPlayer
      src={videoSrc}
      frameRate={frameRate}
      aspectRatio={width / height}
      autoplay={autoplay}
      onPlay={onPlay}
      reviewableId={reviewable.activityId}
      // label={reviewable.label}
    />
  )
}

export default ViewerPlayer
