import type { Page } from '@playwright/test'
import { AccessGroupsPage } from '../pages/AccessGroupsPage'
import { AccountPage } from '../pages/AccountPage'
import { AnatomyPresetsPage } from '../pages/AnatomyPresetsPage'
import { TeamsPage } from '../pages/TeamsPage'
import { DashboardTasksPage } from '../pages/DashboardTasksPage'
import { InboxPage } from '../pages/InboxPage'
import { adminCredentials, signInAs } from '@ynput/ayon-e2e'
import { watchPageHealth } from '../support/pageHealth'
import { button, column, defineRouteTests, expect, heading, test, visible } from './smokeFixtures'

// an addon's tab (Power Pack's History) opens first in the side panel, Save is in "Changes"
const addonSettingsReady = async (page: Page) => {
  await visible(addonList(page))
  await page.getByRole('button', { name: 'Changes', exact: true }).click()
  await visible(button(page, 'Save Changes'))
}

const manager = (tab: string) => (d: { projectName: string }) =>
  `/manageProjects/${tab}?project=${d.projectName}`

const listRow = (page: Page, list: string) =>
  page.getByRole('grid', { name: list }).getByRole('row').first()
// the addon and site lists show a placeholder when they are empty
const addonList = (page: Page) =>
  listRow(page, 'Addons').or(page.getByText(/^(No addons found|No bundle set to)/))
const siteList = (page: Page) => listRow(page, 'Sites').or(page.getByText('No sites found'))

test.describe('smoke: dashboard', () => {
  defineRouteTests([
    {
      name: 'tasks board',
      path: () => '/dashboard/tasks',
      ready: async (page, d) => {
        const dashboard = new DashboardTasksPage(page)
        await visible(page.getByPlaceholder('Filter tasks'))
        await dashboard.selectProject(d.projectName)
        await expect(dashboard.card(d.task.id)).toBeVisible()
      },
    },
    {
      name: 'tasks list',
      path: () => '/dashboard/tasks?view=list',
      ready: async (page, d) => {
        const dashboard = new DashboardTasksPage(page)
        await visible(page.getByPlaceholder('Filter tasks'))
        await dashboard.selectProject(d.projectName)
        await expect(dashboard.listRow(d.task.id)).toBeVisible()
      },
    },
    // FLAG: the header cells of this table have no columnheader role, only sort buttons
    {
      name: 'projects',
      path: () => '/dashboard/projects',
      ready: (page) => visible(button(page, 'Create new project'), column(page, 'Label / Name')),
    },
  ])
})

test.describe('smoke: inbox', () => {
  // as a regular user: an admin's inbox reads every project and fails while tests create/drop one
  for (const tab of ['important', 'other', 'cleared'] as const) {
    test(tab, async ({ browser, createUser }) => {
      const user = await createUser()
      const { context, page } = await signInAs(browser, user.name, user.password)
      try {
        const health = watchPageHealth(page)
        const inbox = new InboxPage(page)
        await inbox.goto(tab)
        await expect(inbox.allCaughtUp).toBeVisible()
        await health.expectHealthy()
      } finally {
        await context.close()
      }
    })
  }
})

test.describe('smoke: projects manager', () => {
  defineRouteTests([
    {
      name: 'anatomy',
      path: manager('anatomy'),
      ready: (page) => visible(heading(page, 'Entity Naming'), button(page, 'Save changes')),
    },
    {
      name: 'project settings',
      path: manager('projectSettings'),
      ready: addonSettingsReady,
    },
    {
      name: 'project permissions',
      path: manager('permissions'),
      ready: (page) =>
        visible(
          page.getByRole('grid', { name: 'Access groups' }),
          heading(page, 'Select an access group to see its permissions'),
        ),
    },
    {
      name: 'project access',
      path: manager('projectAccess'),
      ready: (page) =>
        visible(
          page.getByText('All users', { exact: true }).first(),
          page.getByText('Access groups', { exact: true }).first(),
          page.locator('button[data-tooltip="Filter users"]'),
        ),
    },
    {
      name: 'site settings',
      path: manager('siteSettings'),
      ready: (page) => visible(siteList(page), button(page, 'Save Changes')),
    },
    {
      name: 'roots',
      path: manager('roots'),
      ready: (page) =>
        visible(heading(page, /^No sites/).or(page.getByRole('button', { name: 'Save' }))),
    },
    {
      name: 'teams',
      path: manager('teams'),
      ready: (page) => visible(new TeamsPage(page).createButton, heading(page, 'Team settings')),
    },
  ])
})

test.describe('smoke: studio settings', () => {
  defineRouteTests([
    {
      name: 'global (server config)',
      path: () => '/settings/server',
      ready: (page) => visible(button(page, 'Save changes'), heading(page, 'Global settings')),
    },
    {
      name: 'addons',
      path: () => '/settings/addons',
      ready: (page) =>
        visible(column(page, 'Addons'), column(page, 'Versions'), column(page, 'Bundles')),
    },
    {
      name: 'bundles',
      path: () => '/settings/bundles',
      ready: (page) => visible(button(page, 'Add Bundle'), button(page, 'Upload Addons')),
    },
    {
      name: 'studio settings',
      path: () => '/settings/studio',
      ready: addonSettingsReady,
    },
    {
      name: 'site settings',
      path: () => '/settings/site',
      ready: (page) => visible(siteList(page), button(page, 'Save Changes')),
    },
    {
      name: 'anatomy presets',
      path: () => '/settings/anatomyPresets',
      ready: (page) => {
        const presets = new AnatomyPresetsPage(page)
        return visible(
          presets.row('AYON default (read only)'),
          presets.editor.sectionHeader('Folder types'),
        )
      },
    },
    {
      name: 'attributes',
      path: () => '/settings/attributes',
      ready: (page) => visible(page.getByPlaceholder('Search and filter'), column(page, 'Scopes')),
    },
    {
      name: 'users',
      path: () => '/settings/users',
      ready: (page) =>
        visible(
          page.getByText('Total users'),
          // the page keeps the last filter, which can hide any user
          page.locator('.records-table:not([aria-busy])'),
        ),
    },
    {
      name: 'permissions (access groups)',
      path: () => '/settings/accessGroups',
      ready: (page) =>
        visible(
          new AccessGroupsPage(page).newButton,
          heading(page, 'Select an access group to see its permissions'),
        ),
    },
    {
      name: 'secrets',
      path: () => '/settings/secrets',
      ready: (page) => visible(heading(page, 'Stored secrets'), heading(page, 'New secret')),
    },
  ])
})

test.describe('smoke: studio pages', () => {
  defineRouteTests([
    {
      name: 'events',
      path: () => '/events',
      ready: (page) => visible(button(page, 'Table'), button(page, 'Timeline')),
    },
    {
      name: 'services',
      path: () => '/services',
      ready: (page) => visible(column(page, 'Service name'), button(page, 'New service')),
    },
    // FLAG: the market is read from Ynput Cloud through the server; offline servers answer 503
    {
      name: 'market',
      path: () => '/market',
      ready: (page) => visible(page.getByPlaceholder(/^Search/)),
      skip: async ({ api }) => {
        const res = await api.request.get('/api/market/addons')
        return res.status() === 503 && 'the server is offline, the market needs internet'
      },
    },
    {
      name: 'account: profile',
      path: () => '/account/profile',
      ready: async (page) => {
        await expect(new AccountPage(page).input('Username')).toHaveValue(adminCredentials().name, {
          timeout: 30_000,
        })
      },
    },
    {
      name: 'account: sessions',
      path: () => '/account/sessions',
      ready: (page) => visible(column(page, 'Last active')),
    },
    {
      name: 'account: launchers',
      path: () => '/account/downloads',
      // the card heading is the platform name now (installer platform variants), not "Windows installer"
      ready: (page) =>
        visible(
          page.getByRole('heading', { name: 'Windows', exact: true }),
          heading(page, 'All versions'),
        ),
      skip: async ({ api }) => {
        const { bundles } = await api.get('/api/bundles')
        const { installers } = await api.get('/api/desktop/installers')
        const version = bundles.find((bundle: any) => bundle.isProduction)?.installerVersion
        return (
          !installers.some((i: any) => i.platform === 'windows' && i.version === version) &&
          'the production bundle has no Windows installer'
        )
      },
    },
    {
      name: 'API docs',
      path: () => '/doc/api',
      ready: (page) =>
        visible(page.getByTitle('apidoc').contentFrame().getByPlaceholder('Search...')),
    },
    // FLAG: GraphiQL's toolbar buttons are links without a role, found by their text
    {
      name: 'GraphQL explorer',
      path: () => '/explorer',
      ready: (page) =>
        visible(page.getByTitle('graphiql').contentFrame().getByText('Prettify', { exact: true })),
    },
  ])
})

// FLAG (app bug): the catch-all 404 route in AppRoutes.tsx has no path="*"; unknown URLs render empty
// fixed in ynput/ayon-frontend#2417, switch back to test() once it is merged
test.fixme('smoke: an unknown URL shows the 404 page', async ({ page }) => {
  await page.goto('/e2e-no-such-page')
  await expect(heading(page, 'ERROR 404')).toBeVisible({ timeout: 30_000 })
})
