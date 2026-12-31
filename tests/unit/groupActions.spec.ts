import { expect, test } from '@playwright/test'
import {
  groupActionsByCategory,
  isOpenWithAction,
} from '../../shared/src/containers/Actions/groupActions'

const app = (identifier: string, order?: number) => ({
  identifier: `application.${identifier}`,
  label: identifier,
  category: 'Applications',
  addonName: 'applications',
  order,
})

test('applications keep the order of their settings, with the terminal last', () => {
  // as the server lists them
  const actions = [
    app('debug_terminal', 100),
    app('launch.nuke/16-0', 0),
    app('launch.aftereffects/2025', 0),
    app('launch.maya/2025', 0),
  ]

  expect(actions.every(isOpenWithAction)).toBe(true)
  const [group] = groupActionsByCategory(actions)
  expect(group.actions.map(({ label }) => label)).toEqual([
    'launch.nuke/16-0',
    'launch.aftereffects/2025',
    'launch.maya/2025',
    'debug_terminal',
  ])
})
