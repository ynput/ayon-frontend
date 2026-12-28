import { expect, test } from '@playwright/test'
import { filterHierarchyRows } from '../../shared/src/containers/Slicer/util/hierarchyFilter'

type Folder = { attrib?: Record<string, any>; status?: string; tags?: string[]; type?: string }

const row = (id: string, folder: Folder = {}, subRows: any[] = []) => ({
  id,
  label: id,
  subRows,
  data: {
    id,
    name: id,
    subType: folder.type ?? 'Shot',
    status: folder.status ?? 'In progress',
    tags: folder.tags ?? [],
    attrib: folder.attrib ?? {},
  },
})
const ids = (rows: { id: string; subRows?: any[] }[]): string[] =>
  rows.flatMap((r) => [r.id, ...ids(r.subRows ?? [])])

// sq030 has no shot in the cut, sh030 of sq010 is not in the cut either
const tree = () => [
  row('sq010', { type: 'Sequence' }, [
    row('sh010', { attrib: { cutOrder: 10, inCut: true }, tags: ['hero'] }),
    row('sh020', { attrib: { cutOrder: 2, inCut: true }, status: 'Approved' }),
    row('sh030', { attrib: { cutOrder: null, inCut: null, notes: '' } }),
  ]),
  row('sq030', { type: 'Sequence' }, [row('sh040', { attrib: { notes: 'Retime' } })]),
]
const filter = (conditions: any[]) => ({ conditions, operator: 'and' as const })
const shown = (conditions: any[]) => ids(filterHierarchyRows(tree(), filter(conditions)))

test('has value keeps the folders with a value and the folders above them', () => {
  expect(shown([{ key: 'attrib.cutOrder', operator: 'notnull' }])).toEqual([
    'sq010',
    'sh010',
    'sh020',
  ])
})

test('no value keeps the folders without one', () => {
  expect(shown([{ key: 'attrib.cutOrder', operator: 'isnull' }])).toEqual([
    'sq010',
    'sh030',
    'sq030',
    'sh040',
  ])
})

test('numbers match the picked values', () => {
  expect(shown([{ key: 'attrib.cutOrder', operator: 'in', value: [2] }])).toEqual([
    'sq010',
    'sh020',
  ])
})

test('an unset boolean is No', () => {
  expect(shown([{ key: 'attrib.inCut', operator: 'eq', value: true }])).toEqual([
    'sq010',
    'sh010',
    'sh020',
  ])
  expect(shown([{ key: 'attrib.inCut', operator: 'eq', value: false }])).toEqual([
    'sq010',
    'sh030',
    'sq030',
    'sh040',
  ])
})

test('typed text matches part of the value, an empty text has no value', () => {
  expect(shown([{ key: 'attrib.notes', operator: 'like', value: '%retime%' }])).toEqual([
    'sq030',
    'sh040',
  ])
  const notEmpty = {
    conditions: [
      { key: 'attrib.notes', operator: 'notnull' },
      { key: 'attrib.notes', operator: 'ne', value: '' },
    ],
    operator: 'and',
  }
  expect(shown([notEmpty])).toEqual(['sq030', 'sh040'])
})

test('status, folder type and tags filter like the other tables', () => {
  expect(shown([{ key: 'status', operator: 'in', value: ['Approved'] }])).toEqual([
    'sq010',
    'sh020',
  ])
  // only the matching folders, not the ones inside them
  expect(shown([{ key: 'folderType', operator: 'in', value: ['Sequence'] }])).toEqual([
    'sq010',
    'sq030',
  ])
  expect(shown([{ key: 'tags', operator: 'includesany', value: ['hero'] }])).toEqual([
    'sq010',
    'sh010',
  ])
  // tags: has value
  expect(shown([{ key: 'tags', operator: 'ne', value: [] }])).toEqual(['sq010', 'sh010'])
})
