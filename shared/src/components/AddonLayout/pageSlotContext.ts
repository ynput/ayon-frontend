// The contexts of the project.page and studio.page slots (@ynput/ayon-addon), built from the host's
// providers around a page: ProjectFoldersContextProvider, SlicerProvider and ViewsProvider. Used by
// the app's AddonPages and by the standalone dev shell, so both pass the same context.
import { useCallback, useMemo } from 'react'
import type { FolderInfo, PageViews, ProjectFolders, SlotMap } from '@ynput/ayon-addon'
import { useGetProjectQuery } from '@shared/api'
import { useSlicerContext } from '@shared/containers/Slicer'
import { useViewsContext } from '@shared/containers/Views/context/ViewsContextInstance'
import { useViewUpdateHelper } from '@shared/containers/Views/utils/viewUpdateHelper'
import { useProjectFoldersContext } from '@shared/context/project-folders/ProjectFoldersContextInstance'
import { usePowerpack } from '@shared/context'
import { useSlicerSplitEnabled } from './slicerSplit'

const selectedIds = (selection: Record<string, boolean>) =>
  Object.keys(selection).filter((id) => selection[id])

// the page keeps no local copy of the settings, so there is no local state to set or revert
const noLocalState = () => undefined

/** The page's views, or `undefined` when its description has no `viewType`. */
const usePageViews = (): PageViews | undefined => {
  const views = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const { viewType, viewSettings, isLoadingViews } = views

  const updateSettings = useCallback(
    (settings: Record<string, unknown>) =>
      updateViewSettings(settings, noLocalState, undefined, {}),
    [updateViewSettings],
  )

  return useMemo(
    () =>
      viewType
        ? {
            viewType,
            settings: viewSettings as Record<string, unknown> | undefined,
            isLoading: isLoadingViews,
            updateSettings,
          }
        : undefined,
    [viewType, viewSettings, isLoadingViews, updateSettings],
  )
}

const useProjectFolders = (): ProjectFolders => {
  const {
    folders,
    isLoading,
    getFolderById,
    getParentFolderIds,
    getChildFolderIds,
    getFolderIdsWithoutChildren,
  } = useProjectFoldersContext()

  return useMemo(
    () => ({
      // attrib is typed `object` in the api model
      folders: folders as FolderInfo[],
      isLoading,
      getFolderById: getFolderById as (id: string) => FolderInfo | undefined,
      getParentFolderIds,
      getChildFolderIds,
      getFolderIdsWithoutChildren,
    }),
    [
      folders,
      isLoading,
      getFolderById,
      getParentFolderIds,
      getChildFolderIds,
      getFolderIdsWithoutChildren,
    ],
  )
}

/** The context of a project.page contribution. */
export const useProjectPageSlotContext = (
  projectName: string,
): SlotMap['project.page']['context'] => {
  // already in the cache: ProjectContextProvider runs the same query
  const { data: project } = useGetProjectQuery({ projectName })
  // ProjectPage keeps a slicer per page (SlicerProvider page={module}); the page places it
  const { page, rowSelection, sliceType, slices, getPanelSelection } = useSlicerContext()
  // panels 2+ render only on a <Slicer enableSplit> with a license (a power feature), so only
  // they count; a saved split on a page without enableSplit stays hidden and out of the filter.
  // Until the license is known, a saved split would first reach the page partly.
  // (unknown until the page's <Slicer> mounts: then the saved panels count)
  const splitEnabled = useSlicerSplitEnabled(page) !== false
  const { powerLicense, isLoading: isLoadingLicense } = usePowerpack()
  const isLoadingPanels = splitEnabled && slices.length > 1 && isLoadingLicense
  // keyed by content: getPanelSelection changes with every slicer write (a folder expanded too)
  const panelsKey = JSON.stringify(
    (splitEnabled && powerLicense ? slices : slices.slice(0, 1)).map((panel) => [
      panel.sliceType,
      selectedIds(getPanelSelection(panel.id)),
    ]),
  )
  const slicer = useMemo(
    () => ({
      sliceType,
      selection: selectedIds(rowSelection),
      panels: (JSON.parse(panelsKey) as [string, string[]][]).map(([type, selection]) => ({
        sliceType: type,
        selection,
      })),
      isLoadingPanels,
    }),
    [sliceType, rowSelection, panelsKey, isLoadingPanels],
  )
  const projectFolders = useProjectFolders()
  const views = usePageViews()

  return useMemo(
    () => ({ projectName, project, slicer, projectFolders, views }),
    [projectName, project, slicer, projectFolders, views],
  )
}

/** The context of a studio.page contribution. */
export const useStudioPageSlotContext = (
  selectedProjects: string[],
): SlotMap['studio.page']['context'] => {
  const views = usePageViews()
  return useMemo(() => ({ selectedProjects, views }), [selectedProjects, views])
}
