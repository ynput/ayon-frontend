import { ProjectTableProviderProps } from '@shared/containers'
import { useAppDispatch } from '@state/store'
import { MAX_VIEWER_VERSIONS, openViewer, ViewerState } from '@state/viewer'
import { useCallback } from 'react'
import { useCompareInViewer, useVersionOfTarget } from '@containers/Viewer/useCompareInViewer'

export interface TableOpenViewerProps {
  projectName: string
}

const useTableOpenViewer = ({ projectName }: TableOpenViewerProps) => {
  const dispatch = useAppDispatch()
  const compareInViewer = useCompareInViewer()
  const versionOf = useVersionOfTarget()

  const openPlayer = useCallback<NonNullable<ProjectTableProviderProps['onOpenPlayer']>>(
    async (targetIds, config) => {
      if (targetIds.compareTargets) {
        compareInViewer(projectName, targetIds.compareTargets)
        return
      }

      if (targetIds.timelineTargets) {
        if (targetIds.timelineTargets.length > MAX_VIEWER_VERSIONS) {
          dispatch(openViewer({ projectName, tooManyTargets: targetIds.timelineTargets }))
          return
        }
        // shortcut: one request per entity, the bulk endpoint doesn't say which folder or task a
        // version is from; needs a backend change to raise the limit
        const found = await Promise.all(
          targetIds.timelineTargets.map(async (target) => ({
            target,
            versionId: await versionOf(projectName, target),
          })),
        )
        const withVersion = found.filter(({ versionId }) => versionId)
        // a folder and its task can have the same version
        const versionIds = [...new Set(withVersion.flatMap(({ versionId }) => versionId ?? []))]
        if (versionIds.length > 1) {
          const { folderId, taskId, productId } = withVersion[0].target
          dispatch(
            openViewer({
              projectName,
              quickView: config?.quickView ?? false,
              folderId,
              taskId,
              productId,
              versionIds,
            }),
          )
          return
        }
        // nothing to play one after another: open the one with a version, else the first
        targetIds = withVersion[0]?.target ?? targetIds
      }

      const payload: Partial<ViewerState> = {
        projectName,
        quickView: config?.quickView ?? false,
        goToPosition: config?.goToPosition ?? null,
      }
      // the reviewable the hovered filmstrip came from; the viewer falls back to the first
      // playable one when it is not part of the opened version
      if (config?.reviewableId) payload.reviewableIds = [config.reviewableId]

      if (targetIds.versionId) {
        // several versions (a multi-selection) play one after another on a timeline
        payload.versionIds = targetIds.versionIds?.length
          ? targetIds.versionIds
          : [targetIds.versionId]
        payload.selectedProductId = targetIds.productId
        payload.folderId = targetIds.folderId
      } else if (targetIds.taskId) {
        payload.taskId = targetIds.taskId
      } else if (targetIds.folderId) {
        payload.folderId = targetIds.folderId
      } else if (targetIds.productId) {
        payload.productId = targetIds.productId
      }

      // check if payload has no ids set
      if (
        !payload.folderId &&
        !payload.taskId &&
        !payload.productId &&
        !payload.versionIds?.length
      ) {
        console.warn('No valid targetIds provided to openViewer')
        return
      }

      console.log(`Opening viewer with payload:`, payload)

      dispatch(openViewer(payload))
    },
    [dispatch, projectName, compareInViewer, versionOf], // Ensure openPlayer is memoized,
  )

  return openPlayer
}

export default useTableOpenViewer
