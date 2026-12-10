import { FC, ReactNode, useState, useMemo, useCallback } from 'react'
import { type ViewPreset, type ViewType, WORKING_VIEW_ID, BASE_VIEW_ID } from '../types'
import {
  GetDefaultViewApiResponse,
  useGetWorkingViewQuery,
  useGetViewQuery,
  useListViewsQuery,
  UserModel,
  ViewListItemModel,
  viewsQueries,
  useGetShareOptionsQuery,
  ShareOption,
  useGetBaseViewQuery,
} from '@shared/api'
import useBuildViewMenuItems from '../hooks/useBuildViewMenuItems'
import { ViewMenuItem } from '../ViewsMenu/ViewsMenu'
import { useGlobalContext, usePowerpack } from '@shared/context'
import { useSelectedView } from '../hooks/useSelectedView'
import { type UseViewMutations, useViewsMutations } from '../hooks/useViewsMutations'
import { useBaseViewMutations } from '../hooks/useBaseViewMutations'
import { useSaveViewFromCurrent } from '../hooks/useSaveViewFromCurrent'
import { useViewSettingsChanged } from '../hooks/useViewSettingsChanged'
import { useLocalStorage } from '@shared/hooks/useLocalStorage'
import { isViewStudioScope } from '../utils/isViewStudioScope'
import { ViewsContext } from './ViewsContextInstance'

export type ViewData = GetDefaultViewApiResponse
export type ViewSettings = GetDefaultViewApiResponse['settings']
export type SelectedViewState = ViewData | undefined // id of view otherwise null with use working
export type EditingViewState = string | true | null // id of view being edited otherwise null

export type CollapsedViewState = Record<string, boolean>

export interface ViewsContextValue {
  // State
  viewType?: ViewType
  // the page's view type, also while it runs on settings held by the caller (`controlled`), when
  // `viewType` is unset: what pages are told they run on
  pageViewType?: ViewType
  viewAlias: string
  projectName?: string
  currentUser?: UserModel
  isMenuOpen: boolean
  editingView: EditingViewState
  selectedView: SelectedViewState

  // Views data
  viewsList: ViewListItemModel[]
  viewSettings: ViewSettings | undefined
  // Working view
  workingSettings: ViewSettings | undefined
  workingView: ViewListItemModel | undefined
  isViewWorking: boolean
  onUpdateWorkingView: (
    payload: Partial<ViewData>,
    options?: { selectView?: boolean },
  ) => Promise<void>
  // base views
  projectBaseView: ViewListItemModel | undefined
  studioBaseView: ViewListItemModel | undefined
  editingViewId: string | undefined
  viewMenuItems: ViewMenuItem[]
  editingViewData?: ViewData
  isLoadingEditingViewData: boolean
  isLoadingViews: boolean
  isErrorWorkingView: boolean

  // Data
  shareOptions?: ShareOption[] // available users to share with (undefined means loading)

  // Actions
  setIsMenuOpen: (open: boolean) => void
  setEditingView: (editing: EditingViewState) => void
  setSelectedView: (viewId: string) => void
  onSettingsChanged: (changed: boolean) => void

  // Mutations
  onCreateView: UseViewMutations['onCreateView']
  onDeleteView: UseViewMutations['onDeleteView']
  onUpdateView: UseViewMutations['onUpdateView']

  // Base view mutations
  onCreateBaseView: (isStudioScope: boolean) => Promise<void>
  onUpdateBaseView: (baseViewId: string, isStudioScope: boolean) => Promise<void>
  onDeleteBaseView: (baseViewId: string, isStudioScope: boolean) => Promise<void>
  onLoadBaseView: (isStudioScope: boolean) => Promise<void>

  // Actions (shared)
  resetWorkingView: () => Promise<void>
  // set with `controlled`: hands the changed settings to the caller instead of saving a view
  updateControlledSettings?: (updated: ViewSettings) => void
  // set with `controlled`: changes when the caller's settings are another view's, or start over
  controlledKey?: string
  // set with `controlled` when its settings are a saved view's (a view pinned as a tab): which one.
  // Pages that keep data of their own per view read it from that view.
  controlledView?: { id: string; label: string }

  // api
  api: typeof viewsQueries
  dispatch: any // dispatch is used to dispatch api mutations in pp like the share one.
}

const DEFAULT_VIEW_ALIAS = 'view'

// Stable empty list, so skipped queries do not hand consumers a new array on every render
const NO_VIEWS: ViewListItemModel[] = []

export interface ViewsProviderProps {
  children: ReactNode
  viewType?: string
  viewAlias?: string
  projectName?: string
  dispatch?: any
  // Opt out of loading data the consumer does not use. Both default to true.
  // The default and working views are always loaded.
  include?: {
    viewsList?: boolean // every view of the type, for the views menu
    baseViews?: boolean // project and studio base views
  }
  debug?: {
    powerLicense?: boolean
  }
  // ready-made views of the page, listed in the views menu under the working view
  presets?: ViewPreset[]
  // Settings held by the caller instead of a saved view: no view loads, viewType is ignored.
  // onChange gets only the changed keys; the caller merges them.
  controlled?: {
    settings: ViewSettings | undefined
    onChange: (changed: ViewSettings) => void
    /** what "reset" (Reset filters, the reset shortcut) does instead of resetting the working view */
    onReset?: () => void
    /**
     * changes when the settings are another view's or start over (a revert): pages that keep
     * local copies of some settings drop them
     */
    key?: string
    /** the saved view the settings are, when they are one's (with its unsaved changes) */
    view?: { id: string; label: string }
  }
}

export const ViewsProvider: FC<ViewsProviderProps> = ({
  children,
  viewType: viewTypeProp,
  viewAlias = DEFAULT_VIEW_ALIAS,
  projectName,
  dispatch,
  include,
  debug,
  presets,
  controlled,
}) => {
  // controlled settings never load or save a view
  const viewType = controlled ? undefined : viewTypeProp
  const includeViewsList = include?.viewsList ?? true
  const includeBaseViews = include?.baseViews ?? true

  let { powerLicense } = usePowerpack()
  if (debug?.powerLicense !== undefined) {
    console.warn('Using debug power license:', debug.powerLicense)
    powerLicense = debug.powerLicense
  }

  const { user: currentUser } = useGlobalContext()

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [editingView, setEditingView] = useState<EditingViewState>(null)
  // the same provider can switch to settings held by the caller (a pinned view): the views menu
  // and editor of the page's own views close, before anything draws
  const [wasControlled, setWasControlled] = useState(!!controlled)
  if (wasControlled !== !!controlled) {
    setWasControlled(!!controlled)
    setIsMenuOpen(false)
    setEditingView(null)
  }
  // Collapsed state persisted globally across all viewTypes and projects
  const stateKey = 'viewsMenuCollapsed'

  const [collapsedSections, setCollapsedSections] = useLocalStorage<CollapsedViewState>(
    stateKey,
    {},
  )

  // anything extra to do when a view is created successfully
  const handleOnViewCreated = () => {
    const key = 'myViews'
    // if the section is collapsed, expand it
    if (collapsedSections[key]) {
      const newCollapsedSections = { ...collapsedSections }
      newCollapsedSections[key] = false
      setCollapsedSections(newCollapsedSections)
    }
  }

  // when editing the view, get all users that can be shared to that view
  const { data: shareOptions } = useGetShareOptionsQuery(
    { projectName },
    { skip: !powerLicense || !editingView },
  )

  // setting of default views
  const [selectedView, setSelectedView, previousSelectedViewId, isLoadingDefaultView] =
    useSelectedView({
      viewType: viewType as string,
      projectName: projectName,
    })

  const [viewSettingsChanged, setViewSettingsChanged] = useViewSettingsChanged({
    viewType: viewType as ViewType,
  })

  // Fetch views data and filter out base views
  const { currentData: viewsListRaw = NO_VIEWS, isLoading: isLoadingViewsList } = useListViewsQuery(
    { projectName: projectName, viewType: viewType as string },
    { skip: !viewType || !includeViewsList },
  )

  // Filter out base views from the list
  // Filter out studio working view if in project scope
  const viewsList = useMemo(
    () =>
      viewsListRaw.filter(
        (view) =>
          view.label !== BASE_VIEW_ID && !(projectName && view.working && view.scope === 'studio'),
      ),
    [viewsListRaw],
  )

  const { onCreateView, onDeleteView, onUpdateView, onResetWorkingView } = useViewsMutations({
    viewType,
    projectName,
    viewsList,
    onCreate: handleOnViewCreated,
  })

  //   always get your working view
  const {
    currentData: workingView,
    isLoading: isLoadingWorkingView,
    isError: isErrorWorkingView,
  } = useGetWorkingViewQuery(
    { projectName: projectName, viewType: viewType as string },
    { skip: !viewType },
  )

  // Fetch both project and studio base views
  const { currentData: projectBaseView, isLoading: isLoadingProjectBaseView } = useGetBaseViewQuery(
    { projectName: projectName, viewType: viewType as string },
    { skip: !viewType || !includeBaseViews },
  )
  const { currentData: studioBaseView, isLoading: isLoadingStudioBaseView } = useGetBaseViewQuery(
    { projectName: undefined, viewType: viewType as string },
    { skip: !viewType || !includeBaseViews },
  )

  // isLoadingViews is true ONLY on the very first fetch (no cached data yet).
  // It does NOT flip back to true during background re-fetches (e.g. after a save),
  // which prevents UI flickering in consumers like ProjectOverviewContext.
  const isLoadingViews =
    isLoadingViewsList ||
    isLoadingDefaultView ||
    isLoadingWorkingView ||
    isLoadingProjectBaseView ||
    isLoadingStudioBaseView

  const workingSettings = workingView?.settings

  //   which settings to use for the view
  const viewSettings = controlled
    ? controlled.settings
    : selectedView?.id === WORKING_VIEW_ID
    ? workingSettings
    : selectedView?.settings
  const updateControlledSettings = controlled?.onChange
  const onControlledReset = controlled?.onReset

  // is the working view selected?
  const isViewWorking = selectedView?.id === workingView?.id
  // were we just on a custom view and then edited it and ended up on the working view
  const editingViewId =
    viewSettingsChanged &&
    isViewWorking &&
    !!previousSelectedViewId &&
    previousSelectedViewId !== workingView?.id
      ? previousSelectedViewId
      : undefined

  // get data for the view we are editing
  const { currentData: editingViewDataData, isFetching: isLoadingEditingViewData } =
    useGetViewQuery(
      {
        viewId: editingView as string,
        projectName: isViewStudioScope(editingView as string, viewsList) ? undefined : projectName,
        viewType: viewType as string,
      },
      { skip: !(typeof editingView === 'string') || !powerLicense || !viewType },
    )

  const editingViewData = useMemo(
    () => (editingView === editingViewDataData?.id ? editingViewDataData : undefined),
    [editingView, editingViewDataData],
  )

  const { onSaveViewFromCurrent } = useSaveViewFromCurrent({
    viewType: viewType,
    projectName,
    viewsList,
    sourceSettings: viewSettings,
    onUpdateView: onUpdateView,
  })

  // Base view mutations
  const { onCreateBaseView, onUpdateBaseView, onDeleteBaseView, onLoadBaseView } =
    useBaseViewMutations({
      viewType: viewType as string,
      projectName,
      viewSettings,
      workingView,
      dispatch,
    })

  const onUpdateWorkingView = useCallback(
    async (payload: Partial<ViewData>, { selectView }: { selectView?: boolean } = {}) => {
      if (!workingView?.id) {
        console.error('No working view to update')
        return
      }
      await onUpdateView(workingView.id, payload, !projectName)
      if (selectView) {
        setSelectedView(workingView.id)
      }
    },
    [onUpdateView, workingView],
  )

  // Reset working view to default (empty) settings
  const resetWorkingView = useCallback(async () => {
    // the caller holds the settings: there is no working view to reset
    if (updateControlledSettings) return onControlledReset?.()
    try {
      await onResetWorkingView({
        existingWorkingViewId: workingView?.id,
        selectedViewId: selectedView?.id,
        setSelectedView,
        setSettingsChanged: setViewSettingsChanged,
        notify: true,
      })
    } catch (error) {
      console.error('Failed to reset view:', error)
    }
  }, [
    updateControlledSettings,
    onControlledReset,
    workingView,
    onResetWorkingView,
    selectedView,
    setSelectedView,
    setViewSettingsChanged,
  ])

  // a preset is loaded into the working view, which is then the selected one
  const loadPreset = useCallback(
    async (preset: ViewPreset) => {
      if (updateControlledSettings) return
      try {
        await onResetWorkingView({
          existingWorkingViewId: workingView?.id,
          setSelectedView,
          setSettingsChanged: setViewSettingsChanged,
          notify: true,
          preset,
        })
        setIsMenuOpen(false)
      } catch (error) {
        console.error('Failed to load view preset:', error)
      }
    },
    [
      updateControlledSettings,
      workingView,
      onResetWorkingView,
      setSelectedView,
      setViewSettingsChanged,
    ],
  )

  //   build the menu items for the views
  const viewMenuItems = useBuildViewMenuItems({
    presets,
    onLoadPreset: loadPreset,
    viewsList,
    workingView,
    viewType,
    viewAlias,
    projectName,
    currentUser,
    useWorkingView: !powerLicense,
    editingViewId,
    selectedId: selectedView?.id,
    collapsed: collapsedSections,
    setCollapsed: setCollapsedSections,
    onResetWorkingView: resetWorkingView,
    onSelect: (viewId) => {
      setSelectedView(viewId)
      // reset the settings changed state when switching views
      setViewSettingsChanged(false)
      // close the menu when selecting a view
      setIsMenuOpen(false)
    },
    onEdit: (viewId) => setEditingView(viewId),
    onSave: async (viewId) => onSaveViewFromCurrent(viewId),
  })

  const value: ViewsContextValue = {
    viewType,
    pageViewType: viewTypeProp,
    viewAlias,
    projectName,
    isMenuOpen,
    editingView,
    currentUser,
    selectedView,
    viewSettings,
    editingViewData,
    isLoadingEditingViewData,
    viewsList,
    // Working view
    workingSettings,
    workingView,
    isViewWorking,
    onUpdateWorkingView,
    // base views
    projectBaseView,
    studioBaseView,
    // base view mutations
    onCreateBaseView,
    onUpdateBaseView,
    onDeleteBaseView,
    onLoadBaseView,
    editingViewId,
    viewMenuItems,
    isLoadingViews,
    isErrorWorkingView,
    // data
    shareOptions,
    setIsMenuOpen,
    setEditingView,
    setSelectedView,
    onSettingsChanged: setViewSettingsChanged,
    // mutations
    onCreateView,
    onUpdateView,
    onDeleteView,
    // shared actions
    resetWorkingView,
    updateControlledSettings,
    controlledKey: controlled?.key,
    controlledView: controlled?.view,
    // api
    api: viewsQueries,
    dispatch,
  }

  return <ViewsContext.Provider value={value}>{children}</ViewsContext.Provider>
}
