import { useCallback, useState } from 'react'
import { getRequestErrorString } from '@shared/util'
import axios from 'axios'
import { toast } from 'react-toastify'
import { Clip } from '@ynput/ayon-player/model'
import { ContextMenuItemType } from '@shared/containers'

interface UseSetThumbnailFromFrameProps {
  projectName?: string
}

export interface ThumbnailTarget {
  entityType: 'folder' | 'product' | 'version' | 'representation' | 'task' | 'workfile'
  entityId: string
}

// Server extracts the frame from the original file, so the thumbnail has full quality
const useFrameContextMenu = ({ projectName }: UseSetThumbnailFromFrameProps) => {
  const [isSettingThumbnail, setIsSettingThumbnail] = useState(false)

  const setThumbnailFromFrame = async (clip: Clip, frame: number, targets: ThumbnailTarget[]) => {
    if (isSettingThumbnail || !projectName || !targets.length) return
    setIsSettingThumbnail(true)

    try {
      const results = await Promise.allSettled(
        targets.map(({ entityType, entityId }) =>
          axios.post(`/api/projects/${projectName}/${entityType}/${entityId}/thumbnail/fromFile`, {
            fileId: clip.fileId,
            timestamp: Math.max(0, frame) / clip.fps,
          }),
        ),
      )
      const failures = results.flatMap((result, index) => {
        if (result.status === 'fulfilled') return []
        const error = result.reason
        const message = getRequestErrorString(
          axios.isAxiosError(error) ? error.response?.data?.detail ?? error : error,
        )
        return [`${targets[index].entityType}: ${message}`]
      })
      if (failures.length) {
        toast.error(`Failed to set thumbnail for ${failures.join(', ')}`)
      } else {
        toast.success(`Thumbnail${targets.length > 1 ? 's' : ''} set from frame ${frame + 1}`)
      }
    } finally {
      setIsSettingThumbnail(false)
    }
  }

  const frameContextMenuBuilder = useCallback(
    (clip: Clip, frame: number) => {
      const versionTarget: ThumbnailTarget = {
        entityType: 'version',
        entityId: clip.context.versionId,
      }
      const folderTarget: ThumbnailTarget = {
        entityType: 'folder',
        entityId: clip.context.productFolderId,
      }
      const taskTarget: ThumbnailTarget | null = clip.context.taskId
        ? { entityType: 'task', entityId: clip.context.taskId }
        : null

      const options: ContextMenuItemType[] = [
        {
          label: 'Set thumbnail',
          icon: 'add_photo_alternate',
          disabled: isSettingThumbnail,
          items: [
            {
              label: 'Version',
              disabled: !versionTarget || isSettingThumbnail,
              command: () => versionTarget && setThumbnailFromFrame(clip, frame, [versionTarget]),
            },
            {
              label: 'Folder',
              disabled: !folderTarget || isSettingThumbnail,
              command: () => folderTarget && setThumbnailFromFrame(clip, frame, [folderTarget]),
            },
            {
              label: 'Task',
              disabled: !taskTarget || isSettingThumbnail,
              command: () => taskTarget && setThumbnailFromFrame(clip, frame, [taskTarget]),
            },
            {
              label: 'Version, Folder and Task',
              disabled: !versionTarget || !folderTarget || !taskTarget || isSettingThumbnail,
              command: () =>
                versionTarget &&
                folderTarget &&
                taskTarget &&
                setThumbnailFromFrame(clip, frame, [versionTarget, folderTarget, taskTarget]),
            },
          ],
        },
      ]

      return options
    },
    [isSettingThumbnail],
  )

  return { frameContextMenuBuilder }
}

export default useFrameContextMenu
