import { expect, test } from '@playwright/test'
import { convertTanstackStatesToColumnConfig as saveView } from '../../shared/src/util/columnConfigConverter'
import {
  getTaskColumnId,
  getTaskProgressViewSettings,
  getTaskTypesInScope,
} from '../../shared/src/containers/ProjectTreeTable/taskColumns/taskColumnsHelpers'

const counts = (entries: [string, number][]) =>
  new Map(entries.map(([type, count]) => [type, { count }]))

test.describe('task types in scope', () => {
  test('none while the first counts load', () => {
    expect(getTaskTypesInScope(undefined, false, true)).toEqual(new Set())
  })

  test('unknown when the counts could not be had', () => {
    expect(getTaskTypesInScope(undefined, false, false)).toBeUndefined()
  })

  test('nothing in scope once loaded without tasks', () => {
    expect(getTaskTypesInScope(undefined, true, false)).toEqual(new Set())
  })

  test('the types that have tasks', () => {
    const types = getTaskTypesInScope(
      counts([
        ['Animation', 4],
        ['Lighting', 0],
        ['Compositing', 1],
      ]),
      true,
      false,
    )
    expect(types).toEqual(new Set(['Animation', 'Compositing']))
  })

  test('kept while a new scope is still loading', () => {
    expect(getTaskTypesInScope(counts([['Animation', 2]]), false, true)).toEqual(
      new Set(['Animation']),
    )
  })
})

test.describe('Task progress view', () => {
  test('leaves out the task columns without tasks in scope', () => {
    const settings = getTaskProgressViewSettings(['Animation', 'Lighting'], ['status'])
    expect(settings.dynamicTaskColumns).toBe(true)
    expect(settings.columns.map((column) => column.name)).toEqual([
      'name',
      getTaskColumnId('Animation'),
      getTaskColumnId('Lighting'),
      'status',
    ])
  })
})

test.describe('saving a view while a task column is left out', () => {
  // the table no longer has the column, the view's settings still do
  const lighting = getTaskColumnId('Lighting')
  const animation = getTaskColumnId('Animation')

  test('keeps its visibility, width and place', () => {
    const saved = saveView(
      {
        columnVisibility: { name: true, [animation]: true, [lighting]: true },
        columnOrder: ['name', lighting, animation],
        columnPinning: { left: ['name'], right: [] },
        columnSizing: { [lighting]: 360, [animation]: 250 },
      },
      ['name', animation],
    )
    expect(saved.columns).toEqual([
      expect.objectContaining({ name: 'name', visible: true, pinned: true }),
      expect.objectContaining({ name: lighting, visible: true, width: 360 }),
      expect.objectContaining({ name: animation, visible: true, width: 250 }),
    ])
  })
})
