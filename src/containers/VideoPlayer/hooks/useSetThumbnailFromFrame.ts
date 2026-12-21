import { useState } from 'react'
import { getRequestErrorString } from '@shared/util'
import { toast } from 'react-toastify'

interface UseSetThumbnailFromFrameProps {
  projectName?: string
  fileId?: string
  frameRate: number
}

interface ThumbnailTarget {
  entityType: 'folder' | 'product' | 'version' | 'representation' | 'task' | 'workfile'
  entityId: string
}

// Server extracts the frame from the original file, so the thumbnail has full quality
const useSetThumbnailFromFrame = ({
  projectName,
  fileId,
  frameRate,
}: UseSetThumbnailFromFrameProps) => {
  const [isSettingThumbnail, setIsSettingThumbnail] = useState(false)
  const canSetThumbnail = !!projectName && !!fileId && frameRate > 0

  const setThumbnailFromFrame = async (frame: number, targets: ThumbnailTarget[]) => {
    if (!canSetThumbnail || isSettingThumbnail || !projectName || !fileId || !targets.length) return
    setIsSettingThumbnail(true)
    try {
      // axios loads with the first use
      const { default: axios } = await import('@shared/util/axios')
      const results = await Promise.allSettled(
        targets.map(({ entityType, entityId }) =>
          axios.post(`/api/projects/${projectName}/${entityType}/${entityId}/thumbnail/fromFile`, {
            fileId,
            timestamp: Math.max(0, frame) / frameRate,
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

  return { canSetThumbnail, isSettingThumbnail, setThumbnailFromFrame }
}

export default useSetThumbnailFromFrame
