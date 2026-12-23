import { createSlice, type Dispatch, type PayloadAction } from '@reduxjs/toolkit'
import getInitialStateLocalStorage from './middleware/getInitialStateLocalStorage'
import { cloneDeep, get, set } from 'lodash'

interface PreviewFile {
  id: string
  [key: string]: any
}

interface ShareState {
  name?: string | null
  data?: any
  link?: string | null
  img?: string | null
}

export interface ContextState {
  // by folder, product or representation id
  expandedFolders: Record<string, boolean>
  expandedProducts: Record<string, boolean>
  expandedRepresentations: Record<string, boolean>
  filters: { browser: { productTaskTypes: string[] } }
  focused: {
    type: string | null
    subTypes: (string | null | undefined)[]
    folders: string[]
    products: string[]
    versions: string[]
    representations: string[]
    tasks: string[]
    tasksNames: string[]
    workfiles: string[]
    lastFocused: string | null
  }
  // by product id
  selectedVersions: Record<string, { versionId: string; folderId: string }>
  pairing: { taskId: string }[]
  reload: Record<string, unknown>
  breadcrumbs: { scope: string }
  share: ShareState
  uploadProgress: number
  activeReactionPopup: string | null
  previewFiles: PreviewFile[]
  previewFilesProjectName: string
  previewFilesIndex: number | null
  previewFilesActivityId: string | null
}

interface FocusPayload {
  ids?: string[]
  subTypes?: ContextState['focused']['subTypes']
}

const initialState: ContextState = {
  expandedFolders: {},
  expandedProducts: {},
  expandedRepresentations: {},
  filters: {
    browser: {
      productTaskTypes: [],
    },
  },
  focused: {
    type: null,
    subTypes: [],
    folders: [],
    products: [],
    versions: [],
    representations: [],
    tasks: [],
    tasksNames: [],
    workfiles: [],
    lastFocused: null,
  },
  selectedVersions: {},
  pairing: [],
  reload: {},
  breadcrumbs: { scope: '' },
  share: { name: null, data: null, link: null, img: null },
  uploadProgress: 0, // percentage 0 - 100
  activeReactionPopup: null,
  previewFiles: [],
  previewFilesProjectName: '',
  previewFilesIndex: null,
  previewFilesActivityId: null,
}

// all the keys that are stored in local storage
// TODO: remove focus local keys marked with // as they are not used anymore
const localStorageKeys = [
  'expandedFolders',
  'expandedProducts',
  'expandedRepresentations',
  'filters.browser.productTaskTypes',
  'focused.type', //
  'focused.subTypes', //
  'focused.folders', //
  'focused.products', //
  'focused.versions', //
  'focused.tasks', //
  'focused.tasksNames', //
  'focused.workfiles', //
  'selectedVersions', //
]

const initialStateWithLocalStorage = cloneDeep(initialState)

// replace initialState key values with localStorageKeys
localStorageKeys.forEach((key) => {
  const localKey = 'context/' + key.replace(/\./g, '/')
  const initialValue = get(initialStateWithLocalStorage, key)
  const newValue = getInitialStateLocalStorage(localKey, initialValue)

  set(initialStateWithLocalStorage, key, newValue)
})

interface StateUpdate {
  value?: unknown
  // a key of the payload, or true for the whole payload
  payload?: string | true
  initFallback?: boolean
}

// each reducer defined how a specific key is updated, using the payload or a specific value
const reducers: Record<string, Record<string, StateUpdate>> = {
  selectProject: {
    expandedFolders: {
      value: initialState.expandedFolders,
    },
    selectedVersions: {
      value: initialState.selectedVersions,
    },
    pairing: {
      value: initialState.pairing,
    },
    'focused.type': {
      value: initialState.focused.type,
    },
    'focused.subTypes': {
      value: initialState.focused.subTypes,
    },
    'focused.folders': {
      value: initialState.focused.folders,
    },
    'focused.products': {
      value: initialState.focused.products,
    },
    'focused.versions': {
      value: initialState.focused.versions,
    },
    'focused.tasks': {
      value: initialState.focused.tasks,
    },
    'focused.tasksNames': {
      value: initialState.focused.tasksNames,
    },
    'focused.workfiles': {
      value: initialState.focused.workfiles,
    },
  },
  setExpandedFolders: {
    expandedFolders: {
      payload: true,
    },
  },
  setExpandedProducts: {
    expandedProducts: {
      payload: true,
    },
  },
  setExpandedReps: {
    expandedRepresentations: {
      payload: true,
    },
  },
  setFocusedFolders: {
    'focused.type': {
      value: 'folder',
    },
    'focused.subTypes': {
      payload: 'subTypes',
    },
    'focused.folders': {
      payload: 'ids',
    },
    'focused.products': {
      value: [],
    },
    'focused.versions': {
      value: [],
    },
    'focused.tasks': {
      value: [],
    },
    pairing: {
      value: [],
    },
  },
  setFocusedProducts: {
    'focused.type': {
      value: 'product',
    },
    'focused.subTypes': {
      payload: 'subTypes',
    },
    'focused.products': {
      payload: 'ids',
    },
    'focused.versions': {
      value: [],
    },
  },
  setFocusedTasks: {
    'focused.type': {
      value: 'task',
    },
    'focused.subTypes': {
      payload: 'subTypes',
    },
    'focused.tasks': {
      payload: 'ids',
    },
    'focused.tasksNames': {
      payload: 'names',
      initFallback: true,
    },
    'focused.versions': {
      value: [],
    },
  },
  setFocusedWorkfiles: {
    'focused.type': {
      value: 'workfile',
    },
    'focused.subTypes': {
      value: [],
    },
    'focused.workfiles': {
      payload: true,
    },
  },
  setFocusedRepresentations: {
    'focused.type': {
      value: 'representation',
    },
    'focused.subTypes': {
      value: [],
    },
  },
  setFocusedVersions: {
    'focused.type': {
      value: 'version',
    },
    'focused.subTypes': {
      value: [],
    },
    'focused.versions': {
      payload: true,
    },
    'focused.tasks': {
      value: [],
    },
  },
  setFocusedType: {
    'focused.type': {
      payload: 'type',
    },
  },
  setSelectedVersions: {
    selectedVersions: {
      payload: true,
    },
  },
  clearFocus: {
    'focused.type': {
      value: null,
    },
    'focused.subTypes': {
      value: [],
    },
    'focused.folders': {
      value: [],
    },
    'focused.products': {
      value: [],
    },
    'focused.versions': {
      value: [],
    },
  },
  setPairing: {
    pairing: {
      payload: true,
    },
  },
  productSelected: {
    'focused.type': {
      value: 'version',
    },
    'focused.subTypes': {
      value: [],
    },
    'focused.versions': {
      payload: 'versions',
    },
    'focused.products': {
      payload: 'products',
    },
  },
  onUriNavigate: {
    'focused.folders': {
      payload: 'folders',
    },
    'focused.tasks': {
      payload: 'tasks',
    },
    'focused.products': {
      payload: 'products',
    },
    'focused.versions': {
      payload: 'versions',
    },
    'focused.workfiles': {
      payload: 'workfiles',
    },
    'focused.type': {
      payload: 'type',
    },
    'focused.subTypes': {
      value: [],
    },
  },
  updateBrowserFilters: {
    'filters.browser.productTaskTypes': {
      payload: 'productTaskTypes',
    },
  },
}

// we use this function to update the state with the reducer values
const updateStateWithReducer = (
  reducer: Record<string, StateUpdate> | undefined,
  state: ContextState,
  action?: PayloadAction<unknown>,
) => {
  if (!reducer) return

  Object.keys(reducer).forEach((k) => {
    let newValue
    const { value, payload, initFallback } = reducer[k]
    // if value is set, use that
    if (value !== undefined) {
      newValue = value
    }
    // if payload is not a string, use the payload on the action
    else if (typeof payload !== 'string') {
      newValue = action?.payload
    }
    // if payload is a string, use that as the key, split by '.'
    else {
      newValue = get(action?.payload, payload)
    }

    if (newValue === undefined && initFallback) {
      newValue = get(initialStateWithLocalStorage, k)
    }

    if (newValue !== undefined) {
      set(state, k, newValue)
    }
  })
}

const contextSlice = createSlice({
  name: 'context',
  initialState: initialStateWithLocalStorage,
  reducers: {
    selectProject: (state) => {
      updateStateWithReducer(reducers.selectProject, state)
    },
    setExpandedFolders: (state, action: PayloadAction<ContextState['expandedFolders']>) => {
      updateStateWithReducer(reducers.setExpandedFolders, state, action)
    },
    setExpandedProducts: (state, action: PayloadAction<ContextState['expandedProducts']>) => {
      updateStateWithReducer(reducers.setExpandedProducts, state, action)
    },
    setExpandedReps: (state, action: PayloadAction<ContextState['expandedRepresentations']>) => {
      updateStateWithReducer(reducers.setExpandedReps, state, action)
    },
    setFocusedFolders: (state, action: PayloadAction<FocusPayload>) => {
      updateStateWithReducer(reducers.setFocusedFolders, state, action)
    },
    setFocusedProducts: (state, action: PayloadAction<FocusPayload>) => {
      updateStateWithReducer(reducers.setFocusedProducts, state, action)
    },
    setFocusedTasks: (
      state,
      // the task progress page sends an empty list, which changes nothing
      action: PayloadAction<(FocusPayload & { names?: string[] }) | never[]>,
    ) => {
      updateStateWithReducer(reducers.setFocusedTasks, state, action)
    },
    setFocusedWorkfiles: (state, action: PayloadAction<string[]>) => {
      updateStateWithReducer(reducers.setFocusedWorkfiles, state, action)
    },
    setFocusedRepresentations: (state, action: PayloadAction<unknown>) => {
      updateStateWithReducer(reducers.setFocusedRepresentations, state, action)
    },
    setFocusedVersions: (state, action: PayloadAction<string[]>) => {
      updateStateWithReducer(reducers.setFocusedVersions, state, action)
    },
    setFocusedType: (
      state,
      action: PayloadAction<Partial<Pick<ContextState['focused'], 'type'>>>,
    ) => {
      updateStateWithReducer(reducers.setFocusedType, state, action)
    },
    setSelectedVersions: (state, action: PayloadAction<ContextState['selectedVersions']>) => {
      updateStateWithReducer(reducers.setSelectedVersions, state, action)
    },
    clearFocus: (state) => {
      updateStateWithReducer(reducers.clearFocus, state)
    },
    setPairing: (state, action: PayloadAction<ContextState['pairing']>) => {
      updateStateWithReducer(reducers.setPairing, state, action)
    },
    productSelected: (state, action: PayloadAction<{ products: string[]; versions: string[] }>) => {
      updateStateWithReducer(reducers.productSelected, state, action)
    },
    setUri: (state, action: PayloadAction<unknown>) => {
      updateStateWithReducer(reducers.setUri, state, action)
    },
    onUriNavigate: (state, action: PayloadAction<Partial<ContextState['focused']>>) => {
      updateStateWithReducer(reducers.onUriNavigate, state, action)
    },
    updateBrowserFilters: (state, action: PayloadAction<{ productTaskTypes?: string[] }>) => {
      updateStateWithReducer(reducers.updateBrowserFilters, state, action)
    },
    onFocusChanged: (state, action: PayloadAction<string | null>) => {
      state.focused.lastFocused = action.payload
    },
    setReload: (state, action: PayloadAction<{ type: string; reload: unknown }>) => {
      state.reload = {
        ...state.reload,
        [action.payload.type]: action.payload.reload,
      }
    },
    onShare: (state, action: PayloadAction<ShareState | undefined>) => {
      state.share.name = action.payload?.name
      state.share.data = action.payload?.data
      state.share.img = action.payload?.img
      state.share.link = action.payload?.link
    },
    closeShare: (state) => {
      state.share = {
        name: null,
        data: null,
        img: null,
        link: null,
      }
    },
    onUploadProgress: (
      state,
      {
        payload: {
          progress: { loaded, total },
          index,
          filesTotal,
        },
      }: PayloadAction<{
        // the total is missing when the browser can't tell it
        progress: { loaded: number; total?: number }
        index: number
        filesTotal: number
      }>,
    ) => {
      const percent = Math.round(
        ((index - 1) * 100 + (loaded * 100) / (total || loaded)) / filesTotal,
      )
      state.uploadProgress = percent
    },
    onUploadFinished: (state) => {
      state.uploadProgress = 0
    },
    onCommentImageOpen: (
      state,
      action: PayloadAction<{
        files: PreviewFile[]
        projectName: string
        activityId: string
        index: number
      }>,
    ) => {
      // set the preview file
      state.previewFiles = action.payload.files
      state.previewFilesProjectName = action.payload.projectName
      state.previewFilesActivityId = action.payload.activityId
      state.previewFilesIndex = action.payload.index
    },
    onCommentImageActivityAndIndexChange: (
      state,
      action: PayloadAction<{ activityId: string; index: number }>,
    ) => {
      state.previewFilesActivityId = action.payload.activityId
      state.previewFilesIndex = action.payload.index
    },
    onCommentImageIndexChange: (state, action: PayloadAction<{ delta: number }>) => {
      state.previewFilesIndex = (state.previewFilesIndex ?? 0) + action.payload.delta
    },
    onFilePreviewClose: (state) => {
      // clear the preview file
      state.previewFiles = initialState.previewFiles
      state.previewFilesProjectName = initialState.previewFilesProjectName
      state.previewFilesActivityId = null
      state.previewFilesIndex = null
    },
  }, // reducers
})

export const {
  setFocusedFolders,
  setFocusedProducts,
  setFocusedVersions,
  setFocusedTasks,
  setFocusedWorkfiles,
  setFocusedRepresentations,
  setSelectedVersions,
  setExpandedFolders,
  setExpandedReps,
  setExpandedProducts,
  setPairing,
  setReload,
  setFocusedType,
  setUri,
  productSelected,
  onShare,
  closeShare,
  selectProject,
  onFocusChanged,
  onUploadProgress,
  onUploadFinished,
  onUriNavigate,
  updateBrowserFilters,
  onCommentImageOpen,
  onCommentImageIndexChange,
  onCommentImageActivityAndIndexChange,
  onFilePreviewClose,
} = contextSlice.actions

// the update gets the folders open by then: opening a folder with all its subfolders is one per folder
export const updateExpandedFolders =
  (update: (expandedFolders: ContextState['expandedFolders']) => ContextState['expandedFolders']) =>
  (dispatch: Dispatch, getState: () => { context: ContextState }) =>
    dispatch(setExpandedFolders(update(getState().context.expandedFolders)))

export default contextSlice.reducer

// topics that need to set localStorage. If there is no explicit value, it will be the payload value
interface LocalItem {
  key: string
  initialValue: unknown
  value?: unknown
  payload?: string
}

const contextLocalItems: Record<string, LocalItem[]> = {}

// for each reducer we check if we need to set localStorage middleware and what values to set
Object.entries(reducers).forEach(([reducerKey, reducerStates]) => {
  const statePathKeys = Object.keys(reducerStates)
  if (statePathKeys.length === 0) return

  const localStates: string[] = []

  // check if path is in local storage keys
  statePathKeys.forEach((key) => {
    if (localStorageKeys.includes(key)) localStates.push(key)
  })

  // no local states, return
  if (localStates.length === 0) return // this reducer does not affect local storage

  // create the middleware object to update local storage
  const middleware = {
    ['context/' + reducerKey]: localStates.map((key) => {
      const value = reducerStates[key].value
      const payload = reducerStates[key].payload
      const initialValue = get(initialState, key)

      const stateObj: LocalItem = {
        key: `context/${key.replace(/\./g, '/')}`,
        initialValue,
      }
      if (value !== undefined) stateObj.value = value
      else if (typeof payload === 'string') stateObj.payload = payload

      return stateObj
    }),
  }

  // add the middleware to the local storage items
  Object.assign(contextLocalItems, middleware)
})

export { contextLocalItems }
