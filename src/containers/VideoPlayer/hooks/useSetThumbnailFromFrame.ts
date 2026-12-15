import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'

interface UseSetThumbnailFromFrameProps {
  projectName?: string
  entityType?: 'folder' | 'product' | 'version' | 'representation' | 'task' | 'workfile'
  entityId?: string
  fileId?: string
  frameRate: number
}

interface ThumbnailTarget {
  entityType: NonNullable<UseSetThumbnailFromFrameProps['entityType']>
  entityId: string
}

// Server extracts the frame from the original file, so the thumbnail has full quality
const useSetThumbnailFromFrame = ({
  projectName,
  entityType,
  entityId,
  fileId,
  frameRate,
}: UseSetThumbnailFromFrameProps) => {
  const [isSettingThumbnail, setIsSettingThumbnail] = useState(false)
  const canSetThumbnail = !!projectName && !!entityType && !!entityId && !!fileId && frameRate > 0

  const setThumbnailFromFrame = async (frame: number, additionalTargets: ThumbnailTarget[] = []) => {
    if (
      !canSetThumbnail ||
      isSettingThumbnail ||
      !projectName ||
      !entityType ||
      !entityId ||
      !fileId
    )
      return
    setIsSettingThumbnail(true)
    try {
      const targets: ThumbnailTarget[] = [
        { entityType, entityId },
        ...additionalTargets,
      ]
      await Promise.all(
        targets.map(({ entityType, entityId }) =>
          axios.post(`/api/projects/${projectName}/${entityType}/${entityId}/thumbnail/fromFile`, {
            fileId,
            timestamp: Math.max(0, frame) / frameRate,
          }),
        ),
      )
      toast.success(`Thumbnail${targets.length > 1 ? 's' : ''} set from frame ${frame + 1}`)
    } catch (error: any) {
      console.error(error)
      toast.error(error?.response?.data?.detail || 'Failed to set thumbnail')
    } finally {
      setIsSettingThumbnail(false)
    }
  }

  return { canSetThumbnail, isSettingThumbnail, setThumbnailFromFrame }
}

export default useSetThumbnailFromFrame
