import { expect, test } from '@playwright/test'
import type { QueryFilter } from '../../shared/src/api'
import {
  hasQuickFilter,
  toggleQuickFilter,
} from '../../shared/src/containers/Feed/helpers/quickFilters'

test('a quick filter toggles on and off, keeping the other conditions', () => {
  const filter: QueryFilter = {
    operator: 'and',
    conditions: [{ key: 'author', operator: 'in', value: ['demo'] }],
  }
  const on = toggleQuickFilter(filter, 'comments')
  expect(hasQuickFilter(on, 'comments')).toBe(true)
  expect(hasQuickFilter(on, 'checklists')).toBe(false)
  expect(on.conditions).toHaveLength(2)
  expect(toggleQuickFilter(on, 'comments')).toEqual(filter)
})
