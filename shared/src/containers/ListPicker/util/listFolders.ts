import type { EntityList, EntityListFolderModel } from '@shared/api'

// Folders are scoped by list type: a folder without a scope holds every type, a folder whose scope
// has 'review-session' holds review sessions, any other folder holds generic lists. A table shows
// the folders of the list types it shows (no types: every folder).
export const isFolderInScope = (
  folder: EntityListFolderModel,
  entityListTypes = ['generic'],
): boolean => {
  const scope = folder.data?.scope
  if (!scope) {
    // if scope isn't an array, then this folder
    // isn't intended to be displayed in the list picker at all
    return false
  }

  // if no list types are specified or the folder doesn't specify scopes,
  // then we always show it.
  if (entityListTypes.length < 1 || scope.length < 1) {
    return true
  }

  return entityListTypes.some((entityListType) => scope.includes(entityListType))
}

// folder a new list starts in: the first selected folder, else the folder of the first selected list
export const getNewListFolderId = (
  selectedFolderIds: string[],
  selectedLists: Pick<EntityList, 'entityListFolderId'>[],
): string | undefined =>
  selectedFolderIds[0] ||
  selectedLists.find((list) => list.entityListFolderId)?.entityListFolderId ||
  undefined
