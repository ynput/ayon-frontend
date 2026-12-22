import './support/browserGlobals'
import { expect, test } from '@playwright/test'
import searchParamsMiddleware from '../../src/features/middleware/searchParamsMiddleware'
import reducer, {
  MAX_VIEWER_VERSIONS,
  openViewer,
  viewerSearchParams,
} from '../../src/features/viewer'
import { getSessionEntities } from '../../src/containers/Viewer/viewerTargets'

test('a selection over the limit opens the viewer without its versions', () => {
  const versionIds = Array.from({ length: MAX_VIEWER_VERSIONS + 1 }, (_, i) => `v${i}`)

  const state = reducer(undefined, openViewer({ projectName: 'demo', folderId: 'f1', versionIds }))

  expect(state).toMatchObject({ isOpen: true, folderId: null, versionIds: [] })
  expect(state.tooManyTargets).toHaveLength(versionIds.length)

  const atLimit = reducer(
    state,
    openViewer({ projectName: 'demo', folderId: 'f1', versionIds: versionIds.slice(1) }),
  )
  expect(atLimit).toMatchObject({ versionIds: versionIds.slice(1), tooManyTargets: null })
})

test('a review session is made from targets of one type', () => {
  const version = { versionId: 'v1', productId: 'p1', folderId: 'f1' }

  expect(getSessionEntities([version, { ...version, versionId: 'v2' }])).toEqual({
    entityType: 'version',
    entityIds: ['v1', 'v2'],
  })
  expect(getSessionEntities([{ folderId: 'f1' }, { folderId: 'f2' }])).toEqual({
    entityType: 'folder',
    entityIds: ['f1', 'f2'],
  })
  expect(getSessionEntities([{ taskId: 't1' }])).toEqual({ entityType: 'task', entityIds: ['t1'] })
  // these need each target's version
  expect(getSessionEntities([{ folderId: 'f1' }, { taskId: 't1' }])).toBeUndefined()
  expect(getSessionEntities([{ productId: 'p1' }])).toBeUndefined()
})

test('a comparison is in the URL until the viewer opens something else', () => {
  let search = ''
  const { window } = globalThis as any
  const previous = { location: window.location, history: window.history }
  window.location = {
    pathname: '/projects/demo/products',
    get search() {
      return search
    },
  }
  window.history = {
    replaceState: (_state: unknown, _title: string, url: string) => {
      search = new URL(url, 'http://localhost').search
    },
  }
  const dispatch = searchParamsMiddleware(viewerSearchParams)()((action: unknown) => action)

  try {
    dispatch(openViewer({ projectName: 'demo', versionIds: ['v1', 'v2'], compare: true }))
    expect(search).toBe(
      '?viewer_version=v1&viewer_version=v2&project_name=demo&viewer_compare=true',
    )

    dispatch(openViewer({ projectName: 'demo', folderId: 'f1' }))
    expect(search).toBe('?viewer_folder=f1&project_name=demo')
  } finally {
    Object.assign(window, previous)
  }
})
