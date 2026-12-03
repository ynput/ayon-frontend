import { expect, test } from '@playwright/test'
import {
  ICONS_ONLY_WIDTH,
  isIconsOnly,
  LABELS_MIN_WIDTH,
  SIDEBAR_MAX_WIDTH,
  snapSidebarWidth,
  stepSidebarWidth,
} from '../../src/containers/Navigation/sidebarWidth'

test('a drag snaps to icons only or to a width with names, up to the widest', () => {
  expect(snapSidebarWidth(20)).toBe(ICONS_ONLY_WIDTH)
  expect(snapSidebarWidth(55)).toBe(ICONS_ONLY_WIDTH)
  expect(snapSidebarWidth(56)).toBe(LABELS_MIN_WIDTH)
  expect(snapSidebarWidth(90.4)).toBe(90)
  expect(snapSidebarWidth(400)).toBe(SIDEBAR_MAX_WIDTH)
  expect(isIconsOnly(snapSidebarWidth(50))).toBe(true)
  expect(isIconsOnly(snapSidebarWidth(64))).toBe(false)
})

test('arrow keys step the width, and cross between icons only and names in one press', () => {
  expect(stepSidebarWidth(72, -1)).toBe(64)
  expect(stepSidebarWidth(64, -1)).toBe(ICONS_ONLY_WIDTH)
  expect(stepSidebarWidth(ICONS_ONLY_WIDTH, -1)).toBe(ICONS_ONLY_WIDTH)
  expect(stepSidebarWidth(ICONS_ONLY_WIDTH, 1)).toBe(LABELS_MIN_WIDTH)
  expect(stepSidebarWidth(116, 1)).toBe(SIDEBAR_MAX_WIDTH)
})
