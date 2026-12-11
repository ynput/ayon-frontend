import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-toastify'

interface UseSetThumbnailFromFrameProps {
  projectName?: string
  versionId?: string
  fileId?: string
  frameRate: number
}

// Server extracts the frame from the original file, so the thumbnail has full quality
const useSetThumbnailFromFrame = ({
  projectName,
  versionId,
  fileId,
  frameRate,
}: UseSetThumbnailFromFrameProps) => {
  const [isSettingThumbnail, setIsSettingThumbnail] = useState(false)
  const canSetThumbnail = !!projectName && !!versionId && !!fileId && frameRate > 0

  const setThumbnailFromFrame = async (frame: number) => {
    if (!canSetThumbnail || isSettingThumbnail) return
    setIsSettingThumbnail(true)
    try {
      await axios.post(`/api/projects/${projectName}/versions/${versionId}/thumbnail/fromFile`, {
        fileId,
        timestamp: Math.max(0, frame) / frameRate,
      })
      toast.success(`Version thumbnail set from frame ${frame + 1}`)
    } catch (error: any) {
      console.error(error)
      toast.error(error?.response?.data?.detail || 'Failed to set version thumbnail')
    } finally {
      setIsSettingThumbnail(false)
    }
  }

  return { canSetThumbnail, isSettingThumbnail, setThumbnailFromFrame }
}

export default useSetThumbnailFromFrame
