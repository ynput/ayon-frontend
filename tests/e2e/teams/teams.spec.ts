import { expect, test } from '../fixtures'
import { Splitter } from '../pages/Splitter'
import { TeamsPage } from '../pages/TeamsPage'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'
import {
  confirmDialog,
  dialog,
  expectRowSelection,
  menuItem,
  toast,
  uniqueName,
} from '@ynput/ayon-e2e'

test.describe('project teams', () => {
  test('create a team', async ({ page, api, projectName }) => {
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.createButton.click()
    const newTeam = dialog(page, 'Create new team')
    await expect(newTeam).toBeVisible()
    // FLAG: the "Team Name" label is not associated with its input; it is the autofocused field
    const teamName = newTeam.locator('input:focus')
    await teamName.fill('lighting_team')
    await newTeam.getByRole('button', { name: 'Create new team' }).click()

    await expect(toast(page, 'Created lighting_team')).toBeVisible()
    await expect(page.getByRole('row', { name: /lighting_team/ })).toBeVisible()
    await expect
      .poll(async () => (await api.listTeams(projectName)).map((t) => t.name))
      .toEqual(['lighting_team'])
  })

  test('a new team has the users picked in its dialog', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const access = { accessGroups: { [projectName]: [accessGroup] } }
    const first = await createUser(access)
    const second = await createUser(access)
    const other = await createUser(access)
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.createButton.click()
    const newTeam = dialog(page, 'Create new team')
    const userRow = (name: string) => newTeam.getByRole('row').filter({ hasText: name })
    // FLAG: the "Team Name" label is not associated with its input; it is the autofocused field
    await newTeam.locator('input:focus').fill('fx_team')
    await userRow(first.name).click()
    await userRow(second.name).click({ modifiers: ['ControlOrMeta'] })
    await expectRowSelection([userRow(first.name), userRow(second.name)], [userRow(other.name)])
    await newTeam.getByRole('button', { name: 'Create new team' }).click()

    await expect(newTeam).toBeHidden()
    await expect(teams.teamRow('fx_team')).toBeVisible()
    await expect(teams.userRow(first.name)).toContainText('fx_team')
    await expect(teams.userRow(second.name)).toContainText('fx_team')
    await expect(teams.userRow(other.name)).not.toContainText('fx_team')
    const members = (await api.getTeamMembers(projectName, 'fx_team'))!.map((m) => m.name)
    expect(members.sort()).toEqual([first.name, second.name].sort())
  })

  test('delete a team', async ({ page, api, projectName }) => {
    await api.createTeam(projectName, 'keep_team')
    await api.createTeam(projectName, 'old_team')
    await page.goto(`/manageProjects/teams?project=${projectName}`)

    const row = page.getByRole('row', { name: /old_team/ })
    await row.click({ button: 'right' })
    await menuItem(page, 'Delete team').click()
    await confirmDialog(page).getByRole('button', { name: 'Delete' }).click()

    await expect(row).toBeHidden()
    await expect
      .poll(async () => (await api.listTeams(projectName)).map((t) => t.name))
      .toEqual(['keep_team'])
  })

  test('deleting several teams asks once and deletes only those', async ({
    page,
    api,
    projectName,
  }) => {
    for (const name of ['anim_team', 'comp_team', 'keep_team']) {
      await api.createTeam(projectName, name)
    }
    const names = async () => (await api.listTeams(projectName)).map((t) => t.name).sort()
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('anim_team')
    await teams.teamRow('comp_team').click({ modifiers: ['ControlOrMeta'] })
    const selected = [teams.teamRow('anim_team'), teams.teamRow('comp_team')]
    await expectRowSelection(selected, [teams.teamRow('keep_team')])
    const changes = recordChanges(page, /\/teams/)

    await teams.openTeamMenu('comp_team')
    await menuItem(page, 'Delete teams').click()
    await expectConfirm(page, {
      header: 'Delete 2 team(s)',
      message: 'This cannot be undone',
      cancel: 'Cancel',
      confirm: 'Delete',
    })
    await answerConfirm(page, 'Cancel')
    await expectRowSelection(selected, [teams.teamRow('keep_team')])
    expect(await names()).toEqual(['anim_team', 'comp_team', 'keep_team'])
    expect(changes).toEqual([])

    await teams.openTeamMenu('comp_team')
    await menuItem(page, 'Delete teams').click()
    await answerConfirm(page, 'Delete')

    await expect(teams.teamRow('anim_team')).toBeHidden()
    await expect(teams.teamRow('comp_team')).toBeHidden()
    await expect(teams.teamRow('keep_team')).toBeVisible()
    await expect.poll(names).toEqual(['keep_team'])
    expect(changes).toHaveLength(2)
  })

  test('delete a team that is not selected from its context menu', async ({
    page,
    api,
    projectName,
  }) => {
    await api.createTeam(projectName, 'keep_team')
    await api.createTeam(projectName, 'old_team')
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('keep_team')

    await teams.openTeamMenu('old_team')
    await expectRowSelection([teams.teamRow('keep_team')], [teams.teamRow('old_team')])
    await teams.deleteFromMenu()

    await expect(teams.teamRow('old_team')).toBeHidden()
    await expectRowSelection([teams.teamRow('keep_team')])
    await expect
      .poll(async () => (await api.listTeams(projectName)).map((t) => t.name))
      .toEqual(['keep_team'])
  })

  test('duplicate a team that is not selected from its context menu', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const member = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    await api.createTeam(projectName, 'anim_team', [
      { name: member.name, leader: true, roles: ['lead'] },
    ])
    await api.createTeam(projectName, 'other_team')
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('other_team')

    await teams.openTeamMenu('anim_team')
    await expectRowSelection([teams.teamRow('other_team')], [teams.teamRow('anim_team')])
    await teams.duplicateFromMenu('anim_team', 'anim_team_copy')

    await expect(teams.teamRow('anim_team_copy')).toBeVisible()
    await expect
      .poll(() => api.getTeamMembers(projectName, 'anim_team_copy'))
      .toEqual([{ name: member.name, leader: true, roles: ['lead'] }])
    expect(await api.getTeamMembers(projectName, 'other_team')).toEqual([])
    expect(await api.getTeamMembers(projectName, 'anim_team')).toHaveLength(1)
  })

  test('add a user to a team', async ({ page, api, projectName, createUser, accessGroup }) => {
    const user = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    await api.createTeam(projectName, 'fx_team')
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('fx_team')

    await teams.addUserToSelectedTeam(user.name, 'fx_team')

    await expect(teams.userRow(user.name)).toContainText('fx_team')
    await expect
      .poll(async () => (await api.getTeamMembers(projectName, 'fx_team'))?.map((m) => m.name))
      .toEqual([user.name])
  })

  test('add a user that is not selected to a team from its context menu', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const access = { accessGroups: { [projectName]: [accessGroup] } }
    const first = await createUser(access)
    const second = await createUser(access)
    const other = await createUser(access)
    await api.createTeam(projectName, 'fx_team')
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('fx_team')
    await teams.selectUser(first.name)
    await teams.addUserToSelection(second.name)
    const selected = [teams.userRow(first.name), teams.userRow(second.name)]

    await teams.openUserMenu(other.name)
    await expectRowSelection(selected, [teams.userRow(other.name)])
    await menuItem(page, 'Add to fx_team').click()

    await expect(teams.userRow(other.name)).toContainText('fx_team')
    await expect
      .poll(async () => (await api.getTeamMembers(projectName, 'fx_team'))?.map((m) => m.name))
      .toEqual([other.name])
    await expectRowSelection(selected, [teams.userRow(other.name)])
  })

  test('right-clicking a user in the new team dialog keeps the selection', async ({
    page,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const access = { accessGroups: { [projectName]: [accessGroup] } }
    const picked = await createUser(access)
    const other = await createUser(access)
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.createButton.click()
    const newTeam = dialog(page, 'Create new team')
    const userRow = (name: string) => newTeam.getByRole('row').filter({ hasText: name })
    await userRow(picked.name).click()
    await expectRowSelection([userRow(picked.name)])

    await userRow(other.name).click({ button: 'right' })

    await expectRowSelection([userRow(picked.name)], [userRow(other.name)])
    // the new team is not there yet to add them to
    await expect(menuItem(page, 'Add to team')).toBeHidden()
  })

  test('make a team member the team leader', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const user = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    await api.createTeam(projectName, 'comp_team', [{ name: user.name }])
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('comp_team')
    await teams.selectUser(user.name)

    await teams.setLeader(true)

    await expect(page.getByText('0 members · 1 leader')).toBeVisible()
    await expect
      .poll(async () => (await api.getTeamMembers(projectName, 'comp_team'))?.[0]?.leader)
      .toBe(true)
  })

  test('members of the selected team are listed first, or alone', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const access = { accessGroups: { [projectName]: [accessGroup] } }
    const animator = await createUser(access)
    const lighter = await createUser(access)
    await api.createTeam(projectName, 'anim_team', [{ name: animator.name }])
    await api.createTeam(projectName, 'light_team', [{ name: lighter.name }])
    const teams = new TeamsPage(page)
    await teams.goto(projectName)

    await teams.selectTeam('anim_team')
    await expect(teams.userRows.first()).toContainText(animator.name)
    await teams.selectTeam('light_team')
    await expect(teams.userRows.first()).toContainText(lighter.name)
    await expect(teams.userRow(animator.name)).toBeVisible()

    await teams.toggleMembersOnly()
    await expect(teams.userRow(animator.name)).toBeHidden()
    await expect(teams.userRow(lighter.name)).toBeVisible()

    await teams.toggleMembersOnly()
    await teams.searchUsers(animator.name)
    await expect(teams.userRow(animator.name)).toBeVisible()
    await expect(teams.userRow(lighter.name)).toBeHidden()
  })

  test('sort the users by a column title', async ({
    page,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const accessGroups = { [projectName]: [accessGroup] }
    const names = [uniqueName('Alpha'), uniqueName('Beta')]
    for (const fullName of names) await createUser({ fullName, accessGroups })
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    const order = async () => {
      const rows = await teams.userRows.allTextContents()
      return rows.flatMap((text) => names.find((name) => text.includes(name)) ?? [])
    }

    await teams.sortUsers('Full name', 'ascending')
    await expect.poll(order).toEqual(names)
    await teams.sortUsers('Full name', 'descending')
    await expect.poll(order).toEqual([...names].reverse())
  })

  test('the widths of teams, users and settings are kept after a reload', async ({
    page,
    projectName,
  }) => {
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    const splitters = ['Teams', 'Users'].map(
      (name) => new Splitter(page, page.getByRole('grid', { name })),
    )
    const widths = async () => {
      const [list, users] = await Promise.all(splitters.map((splitter) => splitter.widths()))
      return [list.first, users.first, users.second].map(Math.round)
    }
    const [list, users, settings] = await widths()

    await splitters[0].drag(60)
    await splitters[1].drag(-100)
    await expect.poll(async () => (await widths())[0]).toBeGreaterThan(list + 30)
    await expect.poll(async () => (await widths())[1]).toBeLessThan(users - 100)
    await expect.poll(async () => (await widths())[2]).toBeGreaterThan(settings + 60)
    const dragged = await widths()

    await page.reload()
    await expect.poll(widths).toEqual(dragged)
  })

  test('shift click selects a range of users, and a role is set on all of them', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const names: string[] = []
    for (let i = 0; i < 4; i++) {
      names.push((await createUser({ accessGroups: { [projectName]: [accessGroup] } })).name)
    }
    // the order of the list
    const [first, second, third, lead] = names.sort((a, b) => a.localeCompare(b))
    await api.createTeam(projectName, 'comp_team', [
      ...[first, second, third].map((name) => ({ name })),
      { name: lead, roles: ['lead', 'review'] },
    ])
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('comp_team')
    await teams.selectUser(first)

    await teams.selectUsersUpTo(third)
    await expectRowSelection(
      [first, second, third].map((name) => teams.userRow(name)),
      [teams.userRow(lead)],
    )
    await teams.addRole('lead')

    for (const name of [first, second, third]) {
      await expect(teams.userRow(name)).toContainText('lead')
    }
    await expect
      .poll(async () =>
        Object.fromEntries(
          (await api.getTeamMembers(projectName, 'comp_team'))!.map((m) => [m.name, m.roles]),
        ),
      )
      .toEqual({
        [first]: ['lead'],
        [second]: ['lead'],
        [third]: ['lead'],
        [lead]: ['lead', 'review'],
      })
  })
  test('the settings of a team stay inside a narrow window', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    const { name } = await createUser({ accessGroups: { [projectName]: [accessGroup] } })
    await page.setViewportSize({ width: 1300, height: 800 })
    await api.createTeam(projectName, 'comp_team', [{ name, roles: ['lead'] }])
    const teams = new TeamsPage(page)
    await teams.goto(projectName)
    await teams.selectTeam('comp_team')

    await expect(page.getByRole('heading', { name: 'Team settings' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'delete', exact: true })).toBeInViewport({
      ratio: 1,
    })
  })
})
