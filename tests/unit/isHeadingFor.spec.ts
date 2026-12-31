import { expect, test } from '@playwright/test'
import { isHeadingFor } from '../../shared/src/containers/ContextMenu/isHeadingFor'

// a sub-menu beside its item, and the pointer in the middle of that item
const beside = { left: 250, top: 100, right: 450, bottom: 400 }
const start = { x: 100, y: 120 }

test('a pointer going to the next item is not heading for the sub-menu, also when it drifts', () => {
  expect(isHeadingFor(start, { x: 100, y: 150 }, beside)).toBe(false)
  expect(isHeadingFor(start, { x: 106, y: 150 }, beside)).toBe(false)
  expect(isHeadingFor(start, { x: 90, y: 125 }, beside)).toBe(false)
  expect(isHeadingFor(start, start, beside)).toBe(false)
})

test('a pointer going to one of the items of the sub-menu is', () => {
  expect(isHeadingFor(start, { x: 120, y: 120 }, beside)).toBe(true)
  expect(isHeadingFor(start, { x: 120, y: 145 }, beside)).toBe(true)
  // on the left of the menu
  expect(
    isHeadingFor(start, { x: 90, y: 125 }, { left: -200, top: 100, right: 0, bottom: 400 }),
  ).toBe(true)
  // below the item, in a narrow window
  expect(
    isHeadingFor(start, { x: 102, y: 130 }, { left: 40, top: 140, right: 300, bottom: 300 }),
  ).toBe(true)
})
