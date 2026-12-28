import { expect, test } from '@playwright/test'
import type { Contribution } from '../../addon/src/contributions'
import { mayBeAddonRoute, projectRoutePaths } from '../../src/remote/addonRoutePaths'

const route = (path: string, name = 'probe') =>
  ({
    path,
    addon: { name },
    id: path,
    key: name + '.' + path,
    slot: 'project.route',
  } as Contribution<'project.route'>)

test('project routes respect tab owners, legacy URLs and other pages regardless of case', () => {
  const pages = [{ id: 'Board', addon: { name: 'other' } }] as Contribution<'project.page'>[]
  const routes = [
    route('AddOn/:id'),
    route('BOARD/:id'),
    route('Scheduler'),
    route('reports'),
    route('reviews/:id'),
    route('reviews/:id', 'review'),
    route('board/:id', 'other'),
  ]
  expect(projectRoutePaths(routes, pages).map((r) => r.contribution)).toEqual(routes.slice(-2))
})

test('the first equivalent route wins and keeps its parameter names', () => {
  const first = route('Board/:sessionId')
  expect(projectRoutePaths([first, route('board/:other')], [])).toEqual([
    { contribution: first, path: '/projects/:projectName/Board/:sessionId' },
  ])
})

test('pending manifests leave the header on built-in pages', () => {
  for (const url of ['/dashboard/tasks', '/projects/P/tasks', '/projects/P/reviews', '/settings']) {
    expect(mayBeAddonRoute(url)).toBe(false)
  }
  for (const url of ['/board/a', '/projects/P/board/a', '/projects/P/reviews/a']) {
    expect(mayBeAddonRoute(url)).toBe(true)
  }
})
