import { expect, test } from '@playwright/test'
import { placeSubmenu } from '../../shared/src/containers/ContextMenu/placeSubmenu'

const item = { left: 100, top: 200, width: 160, height: 32 }
const list = { width: 180, height: 120 }

test('beside the item where there is room', () => {
  expect(placeSubmenu(item, list, { width: 440, height: 600 })).toEqual({ left: 160, top: 0 })
  expect(placeSubmenu({ ...item, left: 200 }, list, { width: 440, height: 600 })).toEqual({
    left: -180,
    top: 0,
  })
  // moved up from the bottom
  expect(placeSubmenu(item, list, { width: 440, height: 300 })).toEqual({ left: 160, top: -20 })
})

test('inside a window that is too narrow, next to the item', () => {
  const narrow = { ...item, left: 130 }
  // to the right edge of the window, below the item
  expect(placeSubmenu(narrow, list, { width: 440, height: 600 })).toEqual({ left: 130, top: 32 })
  // above it at the bottom
  expect(placeSubmenu(narrow, list, { width: 440, height: 250 })).toEqual({ left: 130, top: -120 })
  // never past the left edge
  expect(placeSubmenu(narrow, { ...list, width: 440 }, { width: 440, height: 600 }).left).toBe(-130)
})
