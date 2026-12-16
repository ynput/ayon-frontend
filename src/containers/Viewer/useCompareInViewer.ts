import { useCallback } from 'react'
import { compareDesc } from 'date-fns'
import { toast } from 'react-toastify'
import { getReviewApi } from '@shared/api'
import type { GetViewerReviewablesParams } from '@shared/api'
import { useAppDispatch } from '@state/store'
import { openViewer } from '@state/viewer'
import { byVersionNumber, latestReviewableDate } from './viewerClips'

/** An entity to compare or play: a version, or a task, folder or product the viewer picks a version of. */
export type CompareTarget = {
  versionId?: string | null
  taskId?: string
  folderId?: string
  productId?: string
}

export const COMPARE_MENU_ITEM = { label: 'Compare in viewer', icon: 'compare', shortcut: 'C' }

/** A key press that compares: C without modifiers, outside a text field. */
export const isCompareKey = (e: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  target: EventTarget | null
}) => {
  if (e.key.toLowerCase() !== 'c' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false
  const el = e.target as HTMLElement | null
  return !el?.closest?.('input, textarea, select, [contenteditable="true"]')
}

/**
 * Finds the version of a target. A task, folder or product gets the version "Open in viewer" would
 * show: the last version of the product reviewed last. Undefined when it has none.
 */
export const useVersionOfTarget = () => {
  const dispatch = useAppDispatch()

  return useCallback(
    async (projectName: string, { versionId, ...target }: CompareTarget) => {
      if (versionId) return versionId
      const query = dispatch(
        getReviewApi.endpoints.getViewerReviewables.initiate({
          projectName,
          ...target,
        } as GetViewerReviewablesParams),
      )
      try {
        const versions = await query.unwrap()
        const product = [...versions].sort((a, b) =>
          compareDesc(latestReviewableDate(a), latestReviewableDate(b)),
        )[0]?.productId
        return versions
          .filter((v) => v.productId === product)
          .sort(byVersionNumber)
          .at(-1)?.id
      } catch {
        return undefined
      } finally {
        query.unsubscribe()
      }
    },
    [dispatch],
  )
}

/** Opens the viewer with the first target's version compared to the second's. */
export const useCompareInViewer = () => {
  const dispatch = useAppDispatch()
  const versionOf = useVersionOfTarget()

  return useCallback(
    async (projectName: string | undefined, targets: CompareTarget[]) => {
      if (!projectName || targets.length !== 2) return
      const versionIds = await Promise.all(targets.map((t) => versionOf(projectName, t)))
      if (versionIds.some((id) => !id)) {
        toast.info('Both items need a version to compare')
        return
      }

      dispatch(openViewer({ projectName, versionIds: versionIds as string[], compare: true }))
    },
    [dispatch, versionOf],
  )
}
