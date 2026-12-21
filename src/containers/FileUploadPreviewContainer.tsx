import { useMemo } from 'react'
import {
  onFilePreviewClose,
  onCommentImageActivityAndIndexChange,
  onCommentImageIndexChange,
} from '@state/context'

import { useAppDispatch, useAppSelector } from '@state/store'
import { lazyComponent } from '@shared/util'

// the preview (file viewers, markdown) loads when a file is first opened
const FileUploadPreview = lazyComponent(() =>
  import('@shared/containers/Feed/components/FileUploadPreview/FileUploadPreview').then(
    (m) => m.default,
  ),
)

const FileUploadPreviewContainer = () => {
  const dispatch = useAppDispatch()
  const {
    previewFiles: files,
    previewFilesIndex: index,
    previewFilesActivityId: activityId,
    previewFilesProjectName: projectName,
  } = useAppSelector((state) => state.context)

  const onNavigate = (payload: any) => {
    if (payload.delta !== undefined) {
      dispatch(onCommentImageIndexChange({ delta: payload.delta }))
    } else {
      dispatch(
        onCommentImageActivityAndIndexChange({
          activityId: payload.activityId,
          index: payload.index,
        }),
      )
    }
  }

  const handleClose = () => {
    dispatch(onFilePreviewClose())
  }


  const preview = useMemo(() => {
    if (!files?.length) return null
    return (
      <FileUploadPreview
        files={files}
        index={index as unknown as number}
        activityId={activityId as unknown as string}
        projectName={projectName}
        onFilePreviewClose={handleClose}
        onNavigate={onNavigate}
      />
    )
  }, [files, index, activityId, projectName] )

  return preview

}

export default FileUploadPreviewContainer
