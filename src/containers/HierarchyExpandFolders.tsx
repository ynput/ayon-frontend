// This is a helper component that expands the parent folders of the focused folders
// we do it like this because uri causes a re-render even when the focused folders do not change
// selecting a product or version will cause this to re-render, not the whole hierarchy

import { FC, useEffect } from 'react'
import { updateExpandedFolders } from '@state/context'
import { useAppDispatch } from '@state/store'
import { useURIContext } from '@shared/context'

interface HierarchyExpandFoldersProps {
  getParentFolderIds: (folderId: string) => string[]
  isSuccess: boolean
  focusedFolders?: string[]
}

const HierarchyExpandFolders: FC<HierarchyExpandFoldersProps> = ({
  getParentFolderIds,
  isSuccess,
  focusedFolders = [],
}) => {
  const dispatch = useAppDispatch()
  const { uri } = useURIContext()

  // when selection changes programmatically, expand the parent folders
  // runs every time the uri changes, not when folders open or close: the user can close them again
  useEffect(() => {
    if (!focusedFolders?.length || !isSuccess) return

    dispatch(
      updateExpandedFolders((expandedFolders: Record<string, boolean>) => {
        const closed = focusedFolders
          .flatMap(getParentFolderIds)
          .filter((id) => !expandedFolders[id])
        if (!closed.length) return expandedFolders
        return { ...expandedFolders, ...Object.fromEntries(closed.map((id) => [id, true])) }
      }),
    )
  }, [uri, isSuccess, focusedFolders, getParentFolderIds, dispatch])

  return null
}

export default HierarchyExpandFolders
