import { expect, test } from '@playwright/test'
import { convertTanstackStatesToColumnConfig as saveView } from '../../shared/src/util/columnConfigConverter'
import {
  getTaskColumnId,
  getTaskProgressViewSettings,
  getTaskTypesFilter,
} from '../../shared/src/containers/ProjectTreeTable/taskColumns/taskColumnsHelpers'

const byType = (types: string[]) => ({
  conditions: [{ key: 'taskType', operator: 'in', value: types }],
  operator: 'and',
})

test.describe('task types filter', () => {
  test('the given types alone', () => {
    expect(JSON.parse(getTaskTypesFilter(['Animation']))).toEqual(byType(['Animation']))
  })

  test('and the page filter', () => {
    const page = { conditions: [{ key: 'status', operator: 'eq', value: 'Approved' }] }
    expect(JSON.parse(getTaskTypesFilter(['FX'], JSON.stringify(page)))).toEqual({
      conditions: [byType(['FX']), page],
      operator: 'and',
    })
  })

  test('a page filter that is not JSON is left out', () => {
    expect(JSON.parse(getTaskTypesFilter(['FX'], 'status'))).toEqual(byType(['FX']))
  })
})

test.describe('Task progress view', () => {
  test('leaves out the task columns without tasks in the rows loaded', () => {
    const settings = getTaskProgressViewSettings(['Animation', 'Lighting'], ['status', 'tags'])
    expect(settings.dynamicTaskColumns).toBe(true)
    expect(settings.columns.map((column) => column.name)).toEqual([
      'thumbnail',
      'name',
      'status',
      getTaskColumnId('Animation'),
      getTaskColumnId('Lighting'),
      'tags',
    ])
    expect(settings.columns.filter((column) => column.pinned).map(({ name }) => name)).toEqual([
      'thumbnail',
      'name',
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
