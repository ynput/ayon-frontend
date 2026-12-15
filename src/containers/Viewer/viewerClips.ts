import { compareDesc } from 'date-fns'
import { clipWithReviewable, versionToClip } from '@ynput/ayon-player/utils'
import type { Clip } from '@ynput/ayon-player/model'
import type {
  DetailsPanelEntityData,
  GetReviewablesResponse,
  ReviewableModel,
  VersionReviewablesModel,
} from '@shared/api'

const PLAYABLE = ['ready', 'conversionRecommended']

type PlayableCheck = {
  availability?: string | null
  mimetype?: string | null
  mediaInfo?: { frameRate?: number | null; width?: number | null; height?: number | null } | null
}

// unknown = any file type the server can't probe: a video without frame rate and size
export const isPlayable = ({ availability, mimetype, mediaInfo }: PlayableCheck) => {
  if (!PLAYABLE.includes(availability || '')) return false
  if (!mimetype?.includes('video')) return true
  return !!(mediaInfo?.frameRate && mediaInfo?.width && mediaInfo?.height)
}

const toNumber = (value: unknown) => (typeof value === 'number' ? value : undefined)

/**
 * The player clip for one version: its playable reviewables, showing `reviewableId` when it is
 * one of them, else the first. Null when the version has nothing playable. `details` (the
 * version's details panel data) adds the folder and task, which the reviewables response lacks
 * and the header and the comparison picker need.
 */
export const versionClip = (
  projectName: string,
  version: GetReviewablesResponse,
  position: number,
  reviewableId?: string,
  details?: DetailsPanelEntityData,
): Clip | null => {
  const reviewables = (version.reviewables ?? []).filter(isPlayable) as ReviewableModel[]
  const base = versionToClip(projectName)(
    { ...version, reviewables } as VersionReviewablesModel,
    position,
  )
  if (!base) return null

  const chosen = reviewables.find((r) => r.fileId === reviewableId)
  const clip = chosen ? clipWithReviewable(projectName)(base, chosen) : base
  const { folder, task } = details ?? {}

  return {
    ...clip,
    // unique within the viewer: the same version can't be in it twice at one position
    listItemId: `${position}:${version.id}`,
    frameStart: toNumber(version.attrib?.frameStart),
    frameEnd: toNumber(version.attrib?.frameEnd),
    context: {
      ...clip.context,
      productFolderId: folder?.id ?? '',
      path: folder?.path ?? '',
      taskId: task?.id,
      taskName: task?.name,
      taskType: task?.taskType,
    },
  }
}

// the newest reviewable of a version, to pick the product with the latest review
export const latestReviewableDate = (version: GetReviewablesResponse) =>
  (version.reviewables ?? []).reduce(
    (latest, r) =>
      compareDesc(latest, new Date(r.createdAt || 0)) === 1 ? new Date(r.createdAt || 0) : latest,
    new Date(0),
  )

export const byVersionNumber = (a: GetReviewablesResponse, b: GetReviewablesResponse) =>
  parseInt(a.version, 10) - parseInt(b.version, 10)
