import { useRef, useState, Dispatch, SetStateAction, MutableRefObject, RefObject } from 'react'

interface UseVideoSeekingDeps {
  setIsPlaying: Dispatch<SetStateAction<boolean>>
  setCurrentTime: Dispatch<SetStateAction<number>>
}

const useVideoSeeking = (
  videoRef: RefObject<HTMLVideoElement | null>,
  frameRate: number,
  isTransitioning: MutableRefObject<boolean>,
  { setIsPlaying, setCurrentTime }: UseVideoSeekingDeps,
) => {
  const initialPosition = useRef(0) // in seconds
  const seekedToInitialPosition = useRef(false)

  const seekToTime = (newTime: number): boolean => {
    const videoElement = videoRef.current
    if (!videoElement) return false
    if (newTime === videoElement.currentTime) return false
    // HAVE_METADATA: a seek still in progress also drops the state to this, and
    // 'loadedmetadata' won't fire again, so waiting for it would lose the seek
    if (videoElement.readyState >= videoElement.HAVE_METADATA) {
      videoElement.currentTime = newTime
    } else {
      const onLoadedMetadata = () => {
        videoElement.currentTime = newTime
        videoElement.removeEventListener('loadedmetadata', onLoadedMetadata)
      }
      videoElement.addEventListener('loadedmetadata', onLoadedMetadata)
    }
    initialPosition.current = newTime
    return true
  }

  const seekToFrame = (newFrame: number) => {
    cancelScrub()
    const newTime = newFrame / frameRate
    seekToTime(newTime)
  }

  const seekPreferredInitialPosition = (): boolean => {
    // Called when version is changed to maintain the frame position
    // so the user can compare two frames across versions.
    // Returns true if a seek was initiated (async), false otherwise.
    if (seekedToInitialPosition.current) return false
    seekedToInitialPosition.current = true

    const newTime = initialPosition.current
    if (isNaN(newTime) || newTime < 0) return false

    // Clamp to new video's duration
    const dur = videoRef.current?.duration
    if (!dur || isNaN(dur)) return false
    const clampedTime = Math.min(newTime, dur - 0.001)

    // Always seek if we have a non-zero target
    if (clampedTime > 0) {
      console.debug(
        'VideoPlayer: Setting initial position',
        clampedTime,
        'from',
        videoRef.current?.currentTime,
      )
      return seekToTime(clampedTime)
    }

    return false
  }

  // The frame the user scrubbed to, until the video has finished seeking there. The trackbar
  // shows it instead of the decoded frame, so the handle doesn't jump back while seeks run.
  const [scrubFrame, setScrubFrame] = useState<number | null>(null)
  const scrubSeekTime = useRef<number | null>(null) // target of the scrub seek that is running
  const pendingScrubTime = useRef<number | null>(null) // newest target that arrived meanwhile
  const scrubSeekId = useRef(0)

  const cancelScrub = () => {
    scrubSeekId.current++
    scrubSeekTime.current = null
    pendingScrubTime.current = null
    setScrubFrame(null)
  }

  const startScrubSeek = (videoElement: HTMLVideoElement, newTime: number) => {
    const seekId = ++scrubSeekId.current
    scrubSeekTime.current = newTime
    const onSeeked = () => {
      if (seekId !== scrubSeekId.current) return
      const next = pendingScrubTime.current
      scrubSeekTime.current = null
      pendingScrubTime.current = null
      if (videoRef.current !== videoElement) return
      // another seek (a frame link, the keyboard) replaced this one: that one wins
      const replaced = Math.abs(videoElement.currentTime - newTime) > 0.5 / frameRate
      if (next !== null && !replaced) {
        startScrubSeek(videoElement, next)
        return
      }
      if (!isTransitioning.current) setCurrentTime(videoElement.currentTime)
      setScrubFrame(null)
    }
    videoElement.addEventListener('seeked', onSeeked, { once: true })
    if (!seekToTime(newTime) && !videoElement.seeking) {
      // already there, no seek will run
      videoElement.removeEventListener('seeked', onSeeked)
      onSeeked()
    }
  }

  const handleScrub = (newFrame: number) => {
    const videoElement = videoRef.current
    if (!videoElement) return
    videoElement.pause()
    const frame = Math.max(0, Math.floor(newFrame))
    const newTime = frame / frameRate
    initialPosition.current = newTime
    if (scrubSeekTime.current !== null) {
      // every new seek aborts the running one, so dragging would show almost no
      // frames: let the running seek finish, then go to the newest target
      pendingScrubTime.current = newTime
      setScrubFrame(frame)
      return
    }
    if (!videoElement.seeking && Math.round(videoElement.currentTime * frameRate) === frame) {
      // pressed on the frame that is already shown
      setScrubFrame(null)
      return
    }
    setScrubFrame(frame)
    startScrubSeek(videoElement, newTime)
  }

  const handlePause = () => {
    // Don't overwrite initialPosition during a transition — it holds the
    // user's position from the previous video, needed for seekPreferredInitialPosition
    if (isTransitioning.current) {
      setTimeout(() => {
        if (videoRef.current?.paused) setIsPlaying(false)
      }, 10)
      return
    }
    const rawTime = videoRef.current?.currentTime
    if (rawTime == null) return
    initialPosition.current = Math.round(rawTime * frameRate) / frameRate
    seekToTime(initialPosition.current)
    setTimeout(() => {
      if (videoRef.current?.paused) {
        seekToTime(initialPosition.current)
        console.debug('VideoPlayer: Paused')
        setIsPlaying(false)
      }
    }, 10)
  }

  return {
    seekToTime,
    seekToFrame,
    handleScrub,
    scrubFrame,
    cancelScrub,
    handlePause,
    seekPreferredInitialPosition,
    initialPosition,
    seekedToInitialPosition,
  }
}

export default useVideoSeeking
