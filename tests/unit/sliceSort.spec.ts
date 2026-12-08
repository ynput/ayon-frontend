import { expect, test } from '@playwright/test'
import {
  filterHierarchyRows,
  resolveSliceSort,
  sortSliceRows,
} from '../../shared/src/containers/Slicer/util/sliceSort'

const row = (id: string, label: string, subRows: any[] = [], attrib: Record<string, any> = {}) => ({
  id,
  label,
  subRows,
  data: { id, attrib },
})
const ids = (rows: { id: string }[]) => rows.map((r) => r.id)

test('an unknown saved sort falls back to the slice default', () => {
  expect(resolveSliceSort('status', { by: 'createdAt' })).toEqual({ by: 'default', desc: false })
})

test('rows sort by name, no value stays on top', () => {
  const rows = [row('noValue', 'No status'), row('b', 'banana'), row('a', 'Apple')]
  expect(ids(sortSliceRows(rows, 'status', { by: 'label', desc: false }))).toEqual([
    'noValue',
    'a',
    'b',
  ])
})

test('list folders keep their order, lists inside them are sorted', () => {
  const lists = [
    row('folder-1', 'Folder', [row('l2', 'beta'), row('l1', 'alpha')]),
    row('l3', 'zeta'),
  ]
  const sorted = sortSliceRows(lists, 'entityList', { by: 'label', desc: false })
  expect(ids(sorted)).toEqual(['folder-1', 'l3'])
  expect(ids(sorted[0].subRows)).toEqual(['l1', 'l2'])
})

// shots of two sequences, cutOrder unlike the name order, sh030 and sq030 not in the cut
const cut = () => [
  row('sq010', 'sq010', [
    row('sq010sh010', 'sh010', [], { cutOrder: 10 }),
    row('sq010sh020', 'sh020', [], { cutOrder: 2 }),
    row('sq010sh030', 'sh030', []),
  ]),
  row('sq020', 'sq020', [
    row('sq020sh010', 'sh010', [], { cutOrder: 100 }),
    row('sq020sh020', 'sh020', [], { cutOrder: 1 }),
  ]),
  row('sq030', 'sq030', [row('sq030sh010', 'sh010', [], { cutOrder: null })]),
]

test('the hierarchy keeps a folder attribute sort', () => {
  expect(resolveSliceSort('hierarchy', { by: 'attrib.cutOrder', desc: true })).toEqual({
    by: 'attrib.cutOrder',
    desc: true,
  })
  expect(resolveSliceSort('status', { by: 'attrib.cutOrder' })).toEqual({
    by: 'default',
    desc: false,
  })
})

test('hierarchy siblings sort by a folder attribute as numbers, no value last', () => {
  const sorted = sortSliceRows(cut(), 'hierarchy', { by: 'attrib.cutOrder', desc: false })
  expect(ids(sorted)).toEqual(['sq010', 'sq020', 'sq030'])
  expect(ids(sorted[0].subRows)).toEqual(['sq010sh020', 'sq010sh010', 'sq010sh030'])
  expect(ids(sorted[1].subRows)).toEqual(['sq020sh020', 'sq020sh010'])

  const desc = sortSliceRows(cut(), 'hierarchy', { by: 'attrib.cutOrder', desc: true })
  expect(ids(desc[0].subRows)).toEqual(['sq010sh010', 'sq010sh020', 'sq010sh030'])
})

test('the hierarchy filter keeps folders with the value and their parents', () => {
  const filtered = filterHierarchyRows(cut(), 'cutOrder', new Set())
  expect(ids(filtered)).toEqual(['sq010', 'sq020'])
  expect(ids(filtered[0].subRows)).toEqual(['sq010sh010', 'sq010sh020'])
  expect(ids(filtered[1].subRows)).toEqual(['sq020sh010', 'sq020sh020'])
})

test('the hierarchy filter keeps selected folders', () => {
  const filtered = filterHierarchyRows(cut(), 'cutOrder', new Set(['sq030sh010']))
  expect(ids(filtered)).toEqual(['sq010', 'sq020', 'sq030'])
  expect(ids(filtered[2].subRows)).toEqual(['sq030sh010'])
})

test('hierarchy folders without the attribute value sort by name in both directions', () => {
  const rows = [
    row('shot10', 'shot10'),
    row('shot2', 'shot2'),
    row('shot5', 'shot5', [], { cutOrder: 5 }),
  ]
  for (const desc of [false, true]) {
    expect(ids(sortSliceRows(rows, 'hierarchy', { by: 'attrib.cutOrder', desc }))).toEqual([
      'shot5',
      'shot2',
      'shot10',
    ])
  }
})
