import { useState, useRef, useMemo, useEffect } from 'react'
import styled from 'styled-components'

import VideoOverlay from './VideoOverlay'
import Trackbar from './Trackbar'
import VideoPlayerControls from './VideoPlayerControls'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import clsx from 'clsx'
import useGoToFrame from './hooks/useGoToFrame'
import { useViewer } from '@context'

import usePlayerPreferences from './hooks/usePlayerPreferences'
import useVideoPlayback from './hooks/useVideoPlayback'
import useVideoSeeking from './hooks/useVideoSeeking'
import useVideoSourceTransition from './hooks/useVideoSourceTransition'
import useVideoDimensions from './hooks/useVideoDimensions'
import useSetThumbnailFromFrame from './hooks/useSetThumbnailFromFrame'
import { useCreateContextMenu } from '@shared/containers/ContextMenu/useCreateContextMenu'

import './utils/videoFrameCallbackPolyfill'

const VideoPlayerContainer = styled.div`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;

  video {
    object-fit: fill !important;
    padding: 0;
    margin: 0;
  }

  .video-row {
    display: flex;
    flex-direction: row;
    justify-content: center;
    align-items: center;
    flex-grow: 1;
    background-color: black;
    &.no-content {
      background-color: unset;
    }
    padding: 0;
    overflow: hidden;

    .video-wrapper {
      position: relative;
      padding: 0;
      margin: 0;
    }
  }

  .controls-row {
    display: flex;
    flex-direction: row;
    justify-content: center;
    align-items: center;
    width: 100%;
    gap: 4px;
    padding: 4px;
  }
`

const AnnotationsContainer = styled.div`
  position: absolute;
  inset: 0;
`

const VideoPlayer = ({
  src,
  frameRate,
  aspectRatio,
  autoplay,
  onPlay,
  reviewableId,
  projectName,
  folderId,
  taskId,
  fileId,
}) => {
  const {
    createToolbar,
    AnnotationsEditorProvider,
    AnnotationsCanvas,
    isLoaded: isLoadedAnnotations,
    useAnnotations,
    selectedVersionId,
    commentFrameLink,
    registerFrameLinkPlayer,
    feedFrameLinks,
  } = useViewer()

  const videoRef = useRef(null)
  const videoRowRef = useRef(null)
  const isTransitioning = useRef(false)

  const [loadError, setLoadError] = useState(null)
  const [bufferedRanges, setBufferedRanges] = useState([])

  // 1. Preferences (independent)
  const { showOverlay, setShowOverlay, loop, setLoop, muted, setMuted } = usePlayerPreferences()

  // 2. Playback (needs refs)
  const {
    currentTime,
    setCurrentTime,
    duration,
    setDuration,
    isPlaying,
    setIsPlaying,
    currentFrame,
    frameCount,
  } = useVideoPlayback(videoRef, frameRate, isTransitioning)

  // 3. Seeking (needs playback setters)
  const {
    seekToFrame,
    handleScrub,
    scrubFrame,
    cancelScrub,
    handlePause,
    seekPreferredInitialPosition,
    initialPosition,
    seekedToInitialPosition,
  } = useVideoSeeking(videoRef, frameRate, isTransitioning, {
    setIsPlaying,
    setCurrentTime,
  })

  // 5. Dimensions (needs showStill from transition)
  // Declared before transition so we can pass setters via onMetadataLoaded
  const { videoDimensions, setVideoDimensions, actualVideoDimensions, setActualVideoDimensions } =
    useVideoDimensions(videoRowRef, aspectRatio, false) // showStill handled by transition re-triggering resize

  // 4. Source transition (needs seekPreferredInitialPosition + dimension setters)
  const { actualSource, showStill, setShowStill } = useVideoSourceTransition(
    src,
    videoRef,
    isTransitioning,
    {
      seekPreferredInitialPosition,
      setCurrentTime,
      initialPosition,
      onMetadataLoaded: ({ duration, dimensions, actualDimensions, isPaused }) => {
        setDuration(duration)
        setVideoDimensions(dimensions)
        setActualVideoDimensions(actualDimensions)
        setIsPlaying(!isPaused)
        setBufferedRanges([])
      },
    },
  )

  useGoToFrame({ setCurrentTime, frameRate, duration, videoElement: videoRef.current })

  // The annotations editor redraws its layers at full video size whenever the page changes, which
  // blocks the main thread on large videos. While the timeline is dragged, and until the video
  // has reached the frame it was dragged to, the annotations are hidden and keep their page.
  const [isDragging, setIsDragging] = useState(false)
  const isScrubbing = isDragging || scrubFrame !== null
  const annotationPage = useRef({ pageNumber: currentFrame, atMediaTime: 0 })
  if (!isScrubbing) {
    annotationPage.current = {
      pageNumber: currentFrame,
      atMediaTime: videoRef.current?.currentTime || 0,
    }
  }

  const { annotations } = useAnnotations()

  const { canSetThumbnail, isSettingThumbnail, setThumbnailFromFrame } = useSetThumbnailFromFrame({
    projectName,
    fileId,
    frameRate,
  })
  const getCurrentFrame = () => Math.round((videoRef.current?.currentTime ?? 0) * frameRate)

  const versionTarget = selectedVersionId
    ? { entityType: 'version', entityId: selectedVersionId }
    : null
  const folderTarget = folderId ? { entityType: 'folder', entityId: folderId } : null
  const taskTarget = taskId ? { entityType: 'task', entityId: taskId } : null

  const [ctxMenuShow] = useCreateContextMenu()
  const handleVideoContextMenu = (e) => {
    if (!canSetThumbnail || loadError) return
    const frame = currentFrame
    ctxMenuShow(e, [
      {
        label: 'Set thumbnail',
        icon: 'add_photo_alternate',
        disabled: isSettingThumbnail,
        items: [
          {
            label: 'Version',
            disabled: !versionTarget || isSettingThumbnail,
            command: () => versionTarget && setThumbnailFromFrame(frame, [versionTarget]),
          },
          {
            label: 'Folder',
            disabled: !folderTarget || isSettingThumbnail,
            command: () => folderTarget && setThumbnailFromFrame(frame, [folderTarget]),
          },
          {
            label: 'Task',
            disabled: !taskTarget || isSettingThumbnail,
            command: () => taskTarget && setThumbnailFromFrame(frame, [taskTarget]),
          },
          {
            label: 'Version, Folder and Task',
            disabled: !versionTarget || !folderTarget || !taskTarget || isSettingThumbnail,
            command: () =>
              versionTarget &&
              folderTarget &&
              taskTarget &&
              setThumbnailFromFrame(frame, [versionTarget, folderTarget, taskTarget]),
          },
        ],
      },
    ])
  }

  // let comments link to the current frame, and jump to a comment's frame
  const handleScrubRef = useRef(handleScrub)
  handleScrubRef.current = handleScrub
  const currentFrameRef = useRef(currentFrame)
  currentFrameRef.current = currentFrame
  useEffect(() => {
    registerFrameLinkPlayer({
      getFrame: () => currentFrameRef.current,
      seekToFrame: (frame) => handleScrubRef.current(frame),
    })
    return () => registerFrameLinkPlayer(null)
  }, [registerFrameLinkPlayer, frameRate])

  // 1-based frames of the comments linked to this version, and the one being written
  const linkedFrames = useMemo(() => {
    const editPreview = commentFrameLink?.editPreview
    const links = feedFrameLinks.filter(
      (link) => link.entityId === selectedVersionId && link.activityId !== editPreview?.activityId,
    )
    if (editPreview?.link?.entityId === selectedVersionId) {
      links.push({ ...editPreview.link, activityId: editPreview.activityId })
    }
    const draft = commentFrameLink?.draft
    if (draft?.entityId === selectedVersionId) links.push(draft)
    return Array.from(new Set(links.map((link) => link.startFrame)))
  }, [feedFrameLinks, commentFrameLink?.draft, commentFrameLink?.editPreview, selectedVersionId])

  const annotatedFrames = useMemo(() => {
    const frames = Object.values(annotations).flatMap(({ range }) => range)
    return Array.from(new Set(frames))
  }, [annotations])

  const handleLoad = () => {
    console.debug('VideoPlayer: handleLoad')
    cancelScrub()
    if (autoplay) {
      setMuted(true)
      videoRef.current.muted = true
      videoRef.current.play()
    } else {
      setMuted(false)
      videoRef.current.muted = false
      setIsPlaying(false)
    }
    if (videoRef.current?.duration < currentTime) {
      const lastFrameTime = Math.max(0, videoRef.current.duration - 1 / frameRate)
      setCurrentTime(lastFrameTime)
      initialPosition.current = lastFrameTime
    }
    setBufferedRanges([])
    setLoadError(null)
    seekedToInitialPosition.current = false
  }

  const handleLoadError = (e) => {
    const code = e.target.error.code
    if (code === 4) {
      setLoadError({ code, message: 'No review for this version' })
    } else {
      setLoadError({ code, message: 'Error loading video' })
    }
    setShowStill(false)
  }

  const handleProgress = (e) => {
    if (isTransitioning.current) return
    const buffered = e.target.buffered
    if (!buffered.length) return
    const ranges = []
    for (let i = 0; i < buffered.length; i++) {
      ranges.push({ start: buffered.start(i) * frameRate, end: buffered.end(i) * frameRate })
    }
    setBufferedRanges(ranges)
  }

  const handleOnPlay = () => {
    cancelScrub()
    onPlay && onPlay()
    setIsPlaying(true)
  }

  const handleEnded = () => {
    if (loop) {
      console.debug('VideoPlayer: Ended, looping')
      videoRef.current.currentTime = 0
      videoRef.current.play()
      return
    }
    console.debug('VideoPlayer: Ended, not looping')
    setIsPlaying(false)
  }

  const handlePlayPause = () => {
    if (videoRef.current.paused) {
      videoRef.current.play()
    } else {
      videoRef.current.pause()
    }
  }

  const handleMuteToggle = (value) => {
    setMuted(value)
    videoRef.current.muted = value
  }

  return (
    <VideoPlayerContainer>
      <AnnotationsEditorProvider
        backgroundRef={videoRef}
        containerDimensions={actualVideoDimensions}
        pageNumber={annotationPage.current.pageNumber}
        id={reviewableId}
        src={src}
        mediaType="video"
        atMediaTime={annotationPage.current.atMediaTime}
      >
        <div
          className={clsx('video-row video-container', { 'no-content': loadError })}
          ref={videoRowRef}
        >
          <div
            className="video-wrapper"
            style={{
              width: videoDimensions.width,
              height: videoDimensions.height,
              position: 'relative',
            }}
            onContextMenu={handleVideoContextMenu}
          >
            <video
              ref={videoRef}
              width={videoDimensions.width}
              height={videoDimensions.height}
              src={actualSource}
              onProgress={handleProgress}
              onEnded={handleEnded}
              onPlay={handleOnPlay}
              onPause={handlePause}
              onLoadedData={handleLoad}
              onError={handleLoadError}
              muted={muted}
              crossOrigin="anonymous"
            />
            <VideoOverlay
              videoWidth={videoDimensions.width}
              videoHeight={videoDimensions.height}
              showOverlay={showOverlay}
              showStill={showStill}
              videoRef={videoRef}
            />
            {AnnotationsCanvas && isLoadedAnnotations && (
              <AnnotationsContainer
                style={{ visibility: isPlaying || isScrubbing ? 'hidden' : 'visible' }}
              >
                {actualVideoDimensions && (
                  <AnnotationsCanvas
                    width={actualVideoDimensions.width}
                    height={actualVideoDimensions.height}
                  />
                )}
              </AnnotationsContainer>
            )}
          </div>
        </div>
        {createToolbar()}
      </AnnotationsEditorProvider>

      <div className="trackbar-row">
        <Trackbar
          currentFrame={currentFrame}
          scrubFrame={scrubFrame}
          frameCount={frameCount}
          frameRate={frameRate}
          onScrub={handleScrub}
          onScrubbingChange={setIsDragging}
          bufferedRanges={bufferedRanges}
          isPlaying={isPlaying}
          highlighted={annotatedFrames}
          linkedFrames={linkedFrames}
        />
      </div>

      <div className="controls-row">
        <VideoPlayerControls
          isPlaying={isPlaying}
          handlePlayPause={handlePlayPause}
          seekToFrame={seekToFrame}
          frameCount={frameCount}
          currentFrame={currentFrame}
          getCurrentFrame={getCurrentFrame}
          setMuted={handleMuteToggle}
          {...{ showOverlay, setShowOverlay, loop, setLoop, muted }}
        />
      </div>
      {loadError && (
        <EmptyPlaceholder
          icon="hide_image"
          message="Unable to load video"
          error={loadError?.code !== 4 && loadError?.message}
        />
      )}
    </VideoPlayerContainer>
  )
}

export default VideoPlayer
