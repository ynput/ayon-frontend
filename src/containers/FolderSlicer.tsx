// The slicer with only the folder tree, for the pages whose lists read the picked folders from the
// store (state.context.focused.folders): workfiles, classic addon pages and the Browser page.
import { useEffect, useMemo } from 'react'
import { isEqual } from 'lodash'
import { Slicer } from '@shared/containers/Slicer'
import { useSlicerContext } from '@shared/containers/Slicer/context/slicer'
import type { SliceTypeField } from '@shared/containers/Slicer'
import { useProjectFoldersContext } from '@shared/context'
import { useAppDispatch, useAppSelector } from '@state/store'
import { setFocusedFolders } from '@state/context'

const SLICE_FIELDS: SliceTypeField[] = [{ value: 'hierarchy' }]

const FolderSlicer = () => {
  const dispatch = useAppDispatch()
  const { rowSelection } = useSlicerContext()
  const { getFolderById } = useProjectFoldersContext()
  const focusedFolders = useAppSelector((state) => state.context.focused.folders)

  const folderIds = useMemo(
    () => Object.keys(rowSelection).filter((id) => rowSelection[id]),
    [rowSelection],
  )

  // also when only the store changes: loading the project clears its folders
  useEffect(() => {
    // the same folders again would clear the selected tasks
    if (isEqual(folderIds, focusedFolders)) return
    const subTypes = folderIds.map((id) => getFolderById(id)?.folderType)
    dispatch(setFocusedFolders({ ids: folderIds, subTypes }))
  }, [folderIds, focusedFolders, getFolderById, dispatch])

  return <Slicer sliceFields={SLICE_FIELDS} />
}

export default FolderSlicer
