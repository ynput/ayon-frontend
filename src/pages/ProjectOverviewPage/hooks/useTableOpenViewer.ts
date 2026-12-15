import { ProjectTableProviderProps } from '@shared/containers'
import { useAppDispatch } from '@state/store'
import { openViewer, ViewerState } from '@state/viewer'
import { useCallback } from 'react'
import { useCompareInViewer } from '@containers/Viewer/useCompareInViewer'

export interface TableOpenViewerProps {
  projectName: string
}

const useTableOpenViewer = ({ projectName }: TableOpenViewerProps) => {
  const dispatch = useAppDispatch()
  const compareInViewer = useCompareInViewer()

  const openPlayer = useCallback<NonNullable<ProjectTableProviderProps['onOpenPlayer']>>(
    (targetIds, config) => {
      if (targetIds.compareTargets) {
        compareInViewer(projectName, targetIds.compareTargets)
        return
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
    [dispatch, projectName, compareInViewer], // Ensure openPlayer is memoized,
  )

  return openPlayer
}

export default useTableOpenViewer
