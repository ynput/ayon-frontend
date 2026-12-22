import { useCallback } from 'react'
import { MAX_VIEWER_VERSIONS } from '@state/viewer'
import type { ViewerTarget } from '@state/viewer'
import { useVersionOfTarget } from './useCompareInViewer'
import { getSessionEntities, type SessionEntities } from './viewerTargets'

/**
 * The entities to make a review session from. Review takes versions, folders or tasks, one type at a
 * time: for anything else (products, or a mix), looks up each target's version, a few at a time.
 */
export const useReviewSessionEntities = () => {
  const versionOf = useVersionOfTarget()

  return useCallback(
    async (projectName: string, targets: ViewerTarget[]): Promise<SessionEntities> => {
      const entities = getSessionEntities(targets)
      if (entities) return entities

      const versionIds = new Set<string>()
      for (let i = 0; i < targets.length; i += MAX_VIEWER_VERSIONS) {
        const found = await Promise.all(
          targets.slice(i, i + MAX_VIEWER_VERSIONS).map((t) => versionOf(projectName, t)),
        )
        found.forEach((id) => id && versionIds.add(id))
      }
      return { entityType: 'version', entityIds: [...versionIds] }
    },
    [versionOf],
  )
}
