// The `player.viewer` slot's contract: how an addon shows a file format in AYON's player (the
// version viewer, Review). AYON's player (`@ynput/ayon-player`) implements the same shapes.

/**
 * The file a viewer opens: one reviewable of a version. `url` is same-origin and authenticated by
 * the session cookie, so `fetch`, `<img>`, pdf.js and similar loaders read it as is.
 */
export interface PlayerViewerFile {
  url: string
  fileId: string
  label: string
  /** content type the server stored, e.g. `application/pdf` */
  mimetype?: string
  /** the file name, when known; its extension is used for matching */
  filename?: string
  /** the version's frame rate: time-based viewers (audio) use it, since comments are saved at frames */
  fps?: number
  /** probe results; empty for files ffprobe can't read (PDF, text, ...) */
  mediaInfo?: Record<string, unknown>
}

/** What a frame source reports once it has opened its file. */
export interface PlayerFrameSourceInfo {
  /** the size of every frame, in pixels */
  width: number
  height: number
  /** frames per second: 1 for pages, the playback rate for time-based media */
  fps: number
  /** pages of a document, or duration × fps */
  frames: number
}

/**
 * The file as a sequence of frames. The player owns everything else: the clock, the canvas, pan
 * and zoom, annotations, comments at a frame, comparison and sync all work on frames.
 */
export interface PlayerFrameSource {
  /** reads what the player needs to lay the clip out (size, frame count); keep it cheap */
  open(signal: AbortSignal): Promise<PlayerFrameSourceInfo>
  /** draws frame `frame` (0-based); the player copies it at once, so one canvas can be reused */
  decode(frame: number): Promise<CanvasImageSource>
  /** frees decoded data while the clip is off screen; `decode()` must still work after */
  suspend?(): void
  /** releases everything; `open()` may be called again later */
  close(): void
  /** the player plays the file's own audio track in sync with the frames */
  audio?: boolean
}

/** A `player.viewer` piece: `engine` default-exports this. */
export type PlayerViewerEngine = (file: PlayerViewerFile) => PlayerFrameSource

/** What a `player.viewer` `component` gets. */
export interface PlayerViewerComponentProps {
  file: PlayerViewerFile
}

/** The player's playback, for an `overlay`. Frames are 0-based, like `decode`. */
export interface PlayerViewerPlayer {
  /** the frame on screen */
  frame: number
  frames: number
  fps: number
  playing: boolean
  play(): void
  pause(): void
  /** shows a frame of this clip */
  seek(frame: number): void
  /** the source draws differently now (a 3D camera moved): the player decodes the shown frame again */
  redraw(): void
}

/**
 * What a `player.viewer` `overlay` gets: a layer over an `engine`'s frames for input of its own
 * (orbiting a 3D view). It gets the pointer while no annotation tool draws; annotations draw on top.
 */
export interface PlayerViewerOverlayProps {
  file: PlayerViewerFile
  /** the frame source the `engine` made for the file */
  source: PlayerFrameSource
  player: PlayerViewerPlayer
}

/**
 * What a `player.viewer` `compare` gets: two files it shows and the state of the player's compare
 * controls. The viewer decides what each mode means for its format (e.g. a code viewer's diff).
 * Without `compare`, the player compares frames itself (wipe, opacity, side-by-side, swap) and
 * components side by side or by swapping.
 */
export interface PlayerViewerCompareProps {
  /** the clip's file (A) */
  file: PlayerViewerFile
  /** the file it is compared with (B) */
  compareFile: PlayerViewerFile
  /** the mode picked in the compare controls */
  style: 'swap' | 'side-by-side' | 'overlay' | 'split'
  /** `swap`: true shows B */
  swapOn: boolean
  /** `split`: the divider, 0 to 1 from the left */
  splitterPosition: number
  /** `overlay`: the opacity of B, 0 to 1 */
  overlayOpacity: number
}

/** What a `player.viewer` contribution describes, besides its `id` and `engine` or `component`. */
export interface PlayerViewerMeta {
  /** shown to users, e.g. "PDF" */
  label: string
  /** content types it shows; `audio/*` matches a family */
  mimetypes?: string[]
  /** file extensions it shows, lower case without the dot */
  extensions?: string[]
  /**
   * `fallback` (the default): only files the player can't show itself (no picture). `prefer`:
   * every file it matches, before the other viewers, video and images included
   */
  when?: 'prefer' | 'fallback'
}
