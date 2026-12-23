import { DetailsPanel } from '../pages/DetailsPanel'
import { ListsPage } from '../pages/ListsPage'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'
import { WorkfilesPage } from '../pages/WorkfilesPage'
import { defineRouteTests, expect, SmokeData, test, visible } from './smokeFixtures'

const project =
  (module: string, query: (d: SmokeData) => string = () => '') =>
  (d: SmokeData) =>
    `/projects/${d.projectName}/${module}${query(d)}`

const details = (type: string, id: (d: SmokeData) => string) => (d: SmokeData) =>
  `?project=${d.projectName}&type=${type}&id=${id(d)}`

test.describe('smoke: project pages', () => {
  defineRouteTests([
    {
      name: 'overview',
      path: project('overview'),
      ready: async (page, d) => {
        await visible(new OverviewPage(page).row(d.folder.name))
      },
    },
    // the old address: Task progress is now a view of the overview
    {
      name: 'task progress',
      path: project('tasks'),
      ready: async (page, d) => {
        await expect(page).toHaveURL(/\/overview\?.*view=task-progress/)
        await visible(new OverviewPage(page).row(d.folder.name))
      },
    },
    {
      name: 'products',
      path: project('products'),
      ready: async (page, d) => {
        await visible(new ProductsPage(page).row(d.product.name))
      },
    },
    {
      name: 'lists',
      path: project('lists'),
      ready: async (page, d) => {
        await visible(new ListsPage(page).listRow(d.list.label))
      },
    },
    // FLAG (app bug, intermittent): ProjectPage's project name race, in WorkfileDetail
    {
      name: 'workfiles',
      path: project('workfiles'),
      fixme:
        'workfiles queries project "null" before ProjectPage sets the project name (fixed in ynput/ayon-frontend#2418)',
      ready: async (page, d) => {
        await visible(
          page.getByPlaceholder('Filter folders'),
          new WorkfilesPage(page).row(d.folder.name),
        )
      },
    },
    // FLAG: there is no default page; ProjectPage redirects to the overview after a 5 s timeout
    {
      name: 'the project URL without a page opens the overview',
      path: (d) => `/projects/${d.projectName}`,
      ready: async (page, d) => {
        await expect(page).toHaveURL(new RegExp(`/projects/${d.projectName}/overview`), {
          timeout: 30_000,
        })
        await visible(new OverviewPage(page).row(d.folder.name))
      },
    },
  ])
})

test.describe('smoke: deep links', () => {
  defineRouteTests([
    {
      name: 'overview with the details of a folder',
      path: project(
        'overview',
        details('folder', (d) => d.folder.id),
      ),
      ready: async (page, d) => {
        await visible(new OverviewPage(page).table)
        await new DetailsPanel(page).expectOpenFor(d.folder.name)
      },
    },
    {
      name: 'overview with the details of a task',
      path: project(
        'overview',
        details('task', (d) => d.task.id),
      ),
      ready: async (page, d) => {
        await visible(new OverviewPage(page).table)
        await new DetailsPanel(page).expectOpenFor(d.task.name)
      },
    },
    {
      name: 'task progress with the details of a task',
      path: project(
        'tasks',
        details('task', (d) => d.task.id),
      ),
      ready: async (page, d) => {
        await expect(page).toHaveURL(/\/overview\?.*view=task-progress/)
        await new DetailsPanel(page).expectOpenFor(d.task.name)
      },
    },
    {
      name: 'products with the details of a version',
      path: project(
        'products',
        details('version', (d) => d.version.id),
      ),
      ready: async (page, d) => {
        await visible(new ProductsPage(page).row(d.product.name))
        await new DetailsPanel(page).expectOpenFor('v001')
      },
    },
    // the old address of the version browser: its products are on the Products page
    {
      name: 'an old version browser link opens products with the details of a version',
      path: project(
        'browser',
        details('version', (d) => d.version.id),
      ),
      ready: async (page, d) => {
        await expect(page).toHaveURL(new RegExp(`/projects/${d.projectName}/products\\?`))
        await visible(new ProductsPage(page).row(d.product.name))
        await new DetailsPanel(page).expectOpenFor('v001')
      },
    },
    {
      name: 'dashboard with the details of a task',
      path: (d) => `/dashboard/tasks${details('task', (d) => d.task.id)(d)}`,
      ready: async (page, d) => {
        await visible(page.getByPlaceholder('Filter tasks'))
        await new DetailsPanel(page).expectOpenFor(d.task.name)
      },
    },
    {
      name: 'lists with a list selected',
      path: project('lists', (d) => `?list=${d.list.id}`),
      ready: async (page, d) => {
        await visible(new ListsPage(page).itemNameCell(d.task.name))
      },
    },
  ])
})
