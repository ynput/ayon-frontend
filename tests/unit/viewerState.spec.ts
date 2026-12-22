import './support/browserGlobals'
import { expect, test } from '@playwright/test'
import searchParamsMiddleware from '../../src/features/middleware/searchParamsMiddleware'
import { MAX_VIEWER_VERSIONS, openViewer, viewerSearchParams } from '../../src/features/viewer'

test('the viewer opens at most MAX_VIEWER_VERSIONS versions', () => {
  const versionIds = Array.from({ length: MAX_VIEWER_VERSIONS + 10 }, (_, i) => `v${i}`)

  const { payload } = openViewer({ projectName: 'demo', folderId: 'f1', versionIds })

  expect(payload.versionIds).toEqual(versionIds.slice(0, MAX_VIEWER_VERSIONS))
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
