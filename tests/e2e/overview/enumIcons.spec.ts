import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { OverviewPage } from '../pages/OverviewPage'

// Resolver attributes exist only for this page: the attribute library is studio-wide
const FAKE_ATTRIBUTES = [
  {
    name: 'e2eUsersEnum',
    scope: ['folder', 'task'],
    position: 9990,
    builtin: false,
    data: {
      type: 'string',
      title: 'E2E users enum',
      enumResolver: 'users',
      enumResolverSettings: { mode: 'both' },
    },
  },
  {
    name: 'e2eProjectsEnum',
    scope: ['folder', 'task'],
    position: 9991,
    builtin: false,
    data: { type: 'string', title: 'E2E projects enum', enumResolver: 'projects' },
  },
]

const withFakeAttributes = (page: Page) =>
  page.route(
    (url) => url.pathname === '/api/info' && url.searchParams.get('full') === 'true',
    async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      await route.fulfill({
        response,
        json: { ...json, attributes: [...(json.attributes || []), ...FAKE_ATTRIBUTES] },
      })
    },
  )

test('resolver icons keep their type: avatars round, thumbnails square, teams as icons', async ({
  page,
  api,
  projectName,
  createUser,
  accessGroup,
}) => {
  const user = await createUser({
    licensed: true,
    accessGroups: { [projectName]: [accessGroup] },
  })
  const team = `team${Date.now()}`
  await api.createTeam(projectName, team, [{ name: user.name }])
  const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
  await api.createTask(projectName, { folderId: folder.id, name: 'anim', taskType: 'Generic' })
  await api.setWorkingViewColumns('overview', projectName, [
    'name',
    'attrib_e2eUsersEnum',
    'attrib_e2eProjectsEnum',
  ])
  await withFakeAttributes(page)

  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sh010')

  await overview.cell('anim', 'attrib_e2eUsersEnum').dblclick()
  const userImg = page.locator(`.options [data-value="${user.name}"] img`)
  await expect(userImg).toHaveAttribute('src', `/api/users/${user.name}/avatar`)
  await expect(userImg).toHaveClass(/avatar/)
  const teamOption = page.locator(`.options [data-value="team:${team}"]`)
  await expect(teamOption.locator('.icon').first()).toHaveText('group')
  await expect(teamOption.locator('img')).toHaveCount(0)
  await overview.nameCell('anim').click()

  await overview.cell('anim', 'attrib_e2eProjectsEnum').dblclick()
  const projectImg = page.locator(`.options [data-value="${projectName}"] img`)
  await projectImg.scrollIntoViewIfNeeded()
  await expect(projectImg).toHaveAttribute(
    'src',
    new RegExp(`/api/projects/${projectName}/thumbnail`),
  )
  await expect(projectImg).not.toHaveClass(/avatar/)
})
