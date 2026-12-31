import { expect, test } from '@playwright/test'
import {
  fillMissingAttribs,
  filterAttribNamesByScope,
  getMissingAttribNames,
  getRequiredAttribNames,
  isAttribPending,
  markEditedAttribs,
  mergeLoadedAttribNames,
  omitRowAttribNames,
} from '../../shared/src/containers/ProjectTreeTable/utils/attribNames'
import { parseAttrib } from '../../shared/src/api/queries/overview/parseJSONField'

const attributes = [
  { name: 'priority', scope: ['folder', 'task'] },
  { name: 'fps', scope: ['folder', 'task', 'version'] },
  { name: 'comment', scope: ['version'] },
  { name: 'description', scope: ['folder', 'task', 'product', 'version'] },
]

test('a table loads the attributes of its visible columns only', () => {
  const names = getRequiredAttribNames({
    attributes,
    // a saved value wins over the default
    columnVisibility: { attrib_fps: true, attrib_description: false },
    defaultColumnVisibility: { attrib_priority: true, attrib_description: true },
  })
  expect(names).toEqual({ primary: ['fps', 'priority'] })
})

test('the parents load the attributes of their own columns', () => {
  const names = getRequiredAttribNames({
    attributes,
    columnVisibility: { attrib_comment: true, folder_attrib_fps: true, task_attrib_priority: true },
    scopes: ['primary', 'folder', 'task', 'product'],
  })
  expect(names).toEqual({ primary: ['comment'], folder: ['fps'], task: ['priority'], product: [] })
})

test('the group-by and sorted attributes are loaded with hidden columns', () => {
  const names = getRequiredAttribNames({
    attributes,
    groupBy: 'attrib.priority',
    sorting: [
      { id: 'attrib_fps', desc: false },
      { id: 'folder_attrib_description', desc: true },
      { id: 'attrib_unknown', desc: false },
    ],
    scopes: ['primary', 'folder'],
  })
  expect(names).toEqual({ primary: ['fps', 'priority'], folder: ['description'] })
})

test('only the attributes of an entity type are asked for it', () => {
  expect(filterAttribNamesByScope(['priority', 'fps', 'comment'], attributes, 'version')).toEqual([
    'fps',
    'comment',
  ])
})

test('attributes without a value are left out, as allAttrib leaves them out', () => {
  expect(parseAttrib({ fps: 25, priority: null, description: undefined, tags: [] })).toEqual({
    fps: 25,
    tags: [],
  })
  expect(parseAttrib('{"fps":24,"comment":null}')).toEqual({ fps: 24 })
  expect(parseAttrib(null)).toEqual({})
})

test('a row knows which attributes it is still missing', () => {
  // without loaded names, the row has all its attributes
  expect(isAttribPending({ loadedAttribNames: null }, 'fps')).toBe(false)
  expect(isAttribPending({}, 'fps')).toBe(false)
  expect(isAttribPending({ loadedAttribNames: ['priority'] }, 'fps')).toBe(true)

  const loaded = mergeLoadedAttribNames(['priority'], ['fps', 'priority'])
  expect(loaded).toEqual(['fps', 'priority'])
  expect(isAttribPending({ loadedAttribNames: loaded }, 'fps')).toBe(false)
  // all attributes stay all attributes
  expect(mergeLoadedAttribNames(null, ['fps'])).toBe(null)
})

test("the rows' attribute names are left out of the cache keys, the parents' are not", () => {
  expect(
    omitRowAttribNames({
      projectName: 'p',
      attribNames: ['fps'],
      versionAttribNames: ['fps'],
      productAttribNames: [],
      itemAttribNames: ['fps'],
      entityAttribNames: ['fps'],
      folderAttribNames: ['priority'],
      withFolderAttrib: true,
    }),
  ).toEqual({ projectName: 'p', folderAttribNames: ['priority'], withFolderAttrib: true })
})

test('a late backfill response only fills the names a row still misses', () => {
  // loaded with all its attributes since (e.g. a realtime refetch): the older response is ignored
  const refetched = { attrib: { fps: 30 }, loadedAttribNames: null }
  expect(fillMissingAttribs(refetched, { fps: 24 }, ['fps'])).toBe(false)
  expect(refetched.attrib).toEqual({ fps: 30 })

  // fps was loaded in the meantime, priority is still missing
  const row = { attrib: { fps: 30 }, loadedAttribNames: ['fps'] }
  expect(getMissingAttribNames(row, ['fps', 'priority'])).toEqual(['priority'])
  expect(fillMissingAttribs(row, { fps: 24, priority: 'high' }, ['fps', 'priority'])).toBe(true)
  expect(row).toEqual({
    attrib: { fps: 30, priority: 'high' },
    loadedAttribNames: ['fps', 'priority'],
  })

  // an empty value removes what the row had for that name
  const stale = { attrib: { comment: 'old' }, loadedAttribNames: [] as string[] }
  fillMissingAttribs(stale, {}, ['comment'])
  expect(stale).toEqual({ attrib: {}, loadedAttribNames: ['comment'] })
})

test('an edited attribute is not overwritten by a column being filled in', () => {
  const row = { attrib: { priority: 'urgent' }, loadedAttribNames: ['fps'] }
  markEditedAttribs(row, { priority: 'urgent' })
  expect(row.loadedAttribNames).toEqual(['fps', 'priority'])
  expect(fillMissingAttribs(row, { priority: 'low' }, ['priority'])).toBe(false)
  expect(row.attrib).toEqual({ priority: 'urgent' })
  // a row with all its attributes stays so
  const full = { loadedAttribNames: null }
  markEditedAttribs(full, { priority: 'urgent' })
  expect(full.loadedAttribNames).toBe(null)
})
