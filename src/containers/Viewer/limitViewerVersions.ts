import { toast } from 'react-toastify'
import { MAX_VIEWER_VERSIONS } from '@state/viewer'

/**
 * The items of a selection the viewer opens: all of them, or the first `MAX_VIEWER_VERSIONS` with a
 * message. Use it before looking up each item's version, which takes one request per item.
 */
export const limitViewerVersions = <T>(items: T[]): T[] => {
  if (items.length <= MAX_VIEWER_VERSIONS) return items
  toast.info(
    `The viewer plays up to ${MAX_VIEWER_VERSIONS} items: opening the first ${MAX_VIEWER_VERSIONS} of the ${items.length} selected`,
  )
  return items.slice(0, MAX_VIEWER_VERSIONS)
}
