import { expect, test } from '@playwright/test'
import type { Filter } from '@ynput/ayon-react-components'
import {
  disableFeaturedVersionExcludes,
  includePickedFeaturedVersions,
  normalizeVersionNumbers,
} from '../../shared/src/components/SearchFilter/versionFilter'
import { getFeaturedVersionFilter } from '../../src/pages/VersionsProductsPage/util/getFeaturedVersionFilter'
import {
  extractFeaturedVersionFilter,
  splitFeaturedVersionFilter,
} from '../../src/pages/ProjectListsPage/util/featuredVersionFilter'

const status = { key: 'entity_status', operator: 'in', value: ['Approved'] } as const

test('Latest Done is sent as featuredOnly, not as a version number', () => {
  const { filters, featuredOnly } = extractFeaturedVersionFilter({
    operator: 'and',
    conditions: [{ key: 'entity_version', operator: 'in', value: ['latestDone'] }, status],
  })
  expect(featuredOnly).toEqual(['latestDone'])
  expect(filters.conditions).toEqual([status])
})

test('version numbers stay in the filter next to featured values, as a list', () => {
  const { filters, featuredOnly } = extractFeaturedVersionFilter({
    operator: 'and',
    conditions: [{ key: 'entity_version', operator: 'in', value: ['hero', 'latest', '3'] }],
  })
  expect(featuredOnly).toEqual(['hero', 'latest'])
  expect(filters.conditions).toEqual([{ key: 'entity_version', operator: 'in', value: ['3'] }])
})

test('filters without featured values are unchanged', () => {
  const { filters, featuredOnly } = extractFeaturedVersionFilter({
    operator: 'and',
    conditions: [status],
  })
  expect(featuredOnly).toBeUndefined()
  expect(filters.conditions).toEqual([status])
})

test('an excluded featured value is dropped, never sent as featuredOnly', () => {
  const { filters, featuredOnly } = extractFeaturedVersionFilter({
    operator: 'and',
    conditions: [{ key: 'entity_version', operator: 'notin', value: ['latest', '3'] }, status],
  })
  expect(featuredOnly).toBeUndefined()
  expect(filters.conditions).toEqual([
    { key: 'entity_version', operator: 'notin', value: ['3'] },
    status,
  ])
})

test('the filter string is split for a request, also inside a nested filter', () => {
  const listsFilter = JSON.stringify({
    operator: 'and',
    conditions: [{ key: 'entity_version', operator: 'in', value: ['latestDone'] }],
  })
  expect(splitFeaturedVersionFilter(listsFilter)).toEqual({
    filter: undefined,
    featuredOnly: ['latestDone'],
  })

  // the deep link check wraps the Lists filter with the item ids
  const ids = { key: 'id', operator: 'in', value: ['a'] }
  const { filter, featuredOnly } = splitFeaturedVersionFilter(
    JSON.stringify({ operator: 'and', conditions: [ids, JSON.parse(listsFilter)] }),
  )
  expect(featuredOnly).toEqual(['latestDone'])
  expect(JSON.parse(filter!).conditions[0]).toEqual(ids)
  expect(splitFeaturedVersionFilter(undefined)).toEqual({})
})

test('the Products page drops an excluded featured value too', () => {
  const { filters, featuredVersionFilter } = getFeaturedVersionFilter({
    operator: 'and',
    conditions: [{ key: 'version_version', operator: 'notin', value: ['latest', '3'] }],
  })
  expect(featuredVersionFilter).toBeUndefined()
  expect(filters.conditions).toEqual([{ key: 'version_version', operator: 'notin', value: ['3'] }])
})

const versionChip = (inverted: boolean, ...values: string[]): Filter => ({
  id: 'entity_version__1',
  type: 'string',
  label: 'Version',
  inverted,
  values: values.map((id) => ({ id, label: id })),
})

test('Excludes is offered for version numbers, not for featured values', () => {
  const options = [{ id: 'entity_version', allowExcludes: true }]
  const allowed = (chip: Filter) => disableFeaturedVersionExcludes(options, [chip])[0].allowExcludes
  expect(allowed(versionChip(false, '3'))).toBe(true)
  expect(allowed(versionChip(false, '3', 'latest'))).toBe(false)
  // a saved view that excludes Latest can be switched back
  expect(allowed(versionChip(true, 'latest'))).toBe(true)
})

test('picking a featured value turns Excludes off, a saved exclude stays', () => {
  const picked = versionChip(true, '3', 'latest')
  expect(includePickedFeaturedVersions([picked], [versionChip(true, '3')])[0].inverted).toBe(false)
  expect(includePickedFeaturedVersions([picked], [picked])).toEqual([picked])
})

test('typed versions become version numbers', () => {
  const ids = (chip: Filter) => normalizeVersionNumbers([chip])[0].values?.map((v) => v.id)
  expect(ids(versionChip(false, 'v003', '010', 'V12', '0', 'v000'))).toEqual(['3', '10', '12', '0'])
  expect(ids(versionChip(false, 'v003', '3', 'latest', 'foo'))).toEqual(['3', 'latest', 'foo'])
  const name = { ...versionChip(false, 'v003'), id: 'entity_name__1' }
  expect(normalizeVersionNumbers([name])).toEqual([name])
})
