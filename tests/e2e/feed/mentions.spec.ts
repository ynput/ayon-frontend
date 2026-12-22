import { Locator, Page } from '@playwright/test'
import { dialog } from '@ynput/ayon-e2e'
import { expect, test } from '../fixtures'
import { AyonApi } from '../support/api'
import { DetailsPanel } from '../pages/DetailsPanel'
import { OverviewPage } from '../pages/OverviewPage'
import { pagePowerPack, powerSearchUnavailable, withoutPowerLicense } from '../support/addons'

/**
 * The commented task is sq010/sh010/lighting. Near it: its sibling task comp, its folder sh010, the
 * sibling shot sh020 and a version of lighting. Far away, in another sequence: sq020/sh030 with the
 * task fxsim and the version renderFar v001.
 */
const setup = async (api: AyonApi, projectName: string) => {
  const sq010 = await api.createFolder(projectName, { name: 'sq010', folderType: 'Sequence' })
  const sh010 = await api.createFolder(projectName, {
    name: 'sh010',
    folderType: 'Shot',
    parentId: sq010.id,
  })
  const sh020 = await api.createFolder(projectName, {
    name: 'sh020',
    folderType: 'Shot',
    parentId: sq010.id,
  })
  const lighting = await api.createTask(projectName, {
    folderId: sh010.id,
    name: 'lighting',
    taskType: 'Lighting',
  })
  const comp = await api.createTask(projectName, {
    folderId: sh010.id,
    name: 'comp',
    taskType: 'Compositing',
  })
  const renderMain = await api.createProduct(projectName, {
    folderId: sh010.id,
    name: 'renderMain',
  })
  const version = await api.createVersion(projectName, {
    productId: renderMain.id,
    version: 1,
    taskId: lighting.id,
  })

  const sq020 = await api.createFolder(projectName, { name: 'sq020', folderType: 'Sequence' })
  const sh030 = await api.createFolder(projectName, {
    name: 'sh030',
    folderType: 'Shot',
    parentId: sq020.id,
  })
  const fxsim = await api.createTask(projectName, {
    folderId: sh030.id,
    name: 'fxsim',
    taskType: 'FX',
  })
  const renderFar = await api.createProduct(projectName, { folderId: sh030.id, name: 'renderFar' })
  const farVersion = await api.createVersion(projectName, { productId: renderFar.id, version: 1 })

  return { sq020, sh010, sh020, sh030, lighting, comp, version, fxsim, farVersion }
}

const openLighting = async (page: Page, projectName: string) => {
  const overview = new OverviewPage(page)
  await overview.goto(projectName)
  await overview.expand('sq010')
  await overview.expand('sh010')
  return overview.openDetails('lighting')
}

const clear = async (editor: Locator) => {
  await editor.press('ControlOrMeta+a')
  await editor.press('Backspace')
}

const bodies = (api: AyonApi, projectName: string, taskId: string) => async () =>
  (await api.listActivities(projectName, 'task', taskId)).map((a) => a.body.trim())

const mentionsOf = (api: AyonApi, projectName: string, entityId: string) => async () =>
  (await api.listFeedActivities(projectName, entityId, { activityTypes: ['comment'] })).map(
    (a) => ({ referenceType: a.referenceType, origin: a.origin?.name }),
  )

// one far entity, typed in several ways
const FAR_QUERIES = ['fxsim', 'sh030', 'sq020', 'renderFar', 'sh030 fxsim']

test.describe('mention picker without the Power Pack', () => {
  test.beforeEach(async ({ page }) => {
    await withoutPowerLicense(page)
  })

  test('one @ lists users, tasks and versions together, @@ and @@@ are gone', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('@')

    await expect(panel.mentionOption('sh010 - comp')).toBeVisible()
    await expect
      .poll(async () => new Set(await panel.mentionOptionTypes()))
      .toEqual(new Set(['Task', 'Version', 'User']))

    // the old version (@@) and task (@@@) pickers
    for (const typed of ['@@v001', '@@@comp']) {
      await clear(panel.commentEditor)
      await panel.commentEditor.pressSequentially(typed)
      await expect(panel.commentEditor).toHaveText(typed)
      await expect(panel.mentionOptions).toHaveCount(0)
    }
  })

  test('the mention buttons narrow the picker to one type, the picker has no filter chips', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    await api.createTeam(projectName, 'lookdev')
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()
    const onlyType = async () => [...new Set(await panel.mentionOptionTypes())]

    await panel.commentEditor.pressSequentially('@look')
    await expect(panel.mentionOption('lookdev')).toBeVisible()
    await expect(panel.mentionPicker.getByRole('button', { name: /^Filter / })).toHaveCount(0)

    await clear(panel.commentEditor)
    await panel.newCommentBox.getByRole('button', { name: 'Mention task' }).click()
    await expect(panel.mentionOption('sh010 - comp')).toBeVisible()
    await expect.poll(onlyType).toEqual(['Task'])

    await clear(panel.commentEditor)
    await panel.newCommentBox.getByRole('button', { name: 'Mention user' }).click()
    await expect.poll(onlyType).toEqual(['User'])

    await clear(panel.commentEditor)
    await expect(panel.mentionOptions).toHaveCount(0)
    await panel.newCommentBox.getByRole('button', { name: 'Mention version' }).click()
    await expect(panel.mentionOption('renderMain - v001')).toBeVisible()
    await expect.poll(onlyType).toEqual(['Version'])
  })

  test('only users, sibling tasks and versions of the commented entity are offered', async ({
    page,
    api,
    projectName,
    createUser,
    accessGroup,
  }) => {
    await setup(api, projectName)
    await createUser({ fullName: 'Zephyr Quill', accessGroups: { [projectName]: [accessGroup] } })
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('@Zephyr')
    await expect(panel.mentionOption('Zephyr Quill')).toBeVisible()

    await clear(panel.commentEditor)
    await panel.commentEditor.pressSequentially('@v001')
    await expect(panel.mentionOption('renderMain - v001')).toBeVisible()

    // no project search without the licence, also once the search debounce is over
    const projectSearches: string[] = []
    page.on('request', (request) => {
      if (/\/projects\/[^/]+\/search\?/.test(request.url())) projectSearches.push(request.url())
    })

    // folders, near or far, and far tasks and versions
    for (const query of ['sh010', 'sh020', ...FAR_QUERIES]) {
      await clear(panel.commentEditor)
      await panel.commentEditor.pressSequentially(`@${query}`)
      await expect(panel.commentEditor).toHaveText(`@${query}`)
      // longer than the search debounce: a search would have started by now
      await page.waitForTimeout(600)
      await expect(
        panel.mentionOptions.filter({ hasText: /Folder$|fxsim|renderFar|sh030|sq020/ }),
        `"@${query}" offers a folder or a far entity`,
      ).toHaveCount(0)
    }
    expect(projectSearches).toEqual([])
  })

  test('folders, browsing and dragging rows in are Power Pack features', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const overview = new OverviewPage(page)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()
    await expect(panel.newCommentBox.getByRole('button', { name: 'Mention task' })).toBeVisible()
    await expect(panel.newCommentBox.getByRole('button', { name: 'Mention folder' })).toHaveCount(0)

    await panel.commentEditor.pressSequentially('@')
    await expect(panel.mentionOption('sh010 - comp')).toBeVisible()
    await expect(panel.mentionOptions.filter({ hasText: /Search project/ })).toHaveCount(0)

    await clear(panel.commentEditor)
    await overview.entityIcon('comp').dragTo(panel.commentEditor)
    await panel.commentEditor.pressSequentially('nothing dropped')
    await expect(panel.commentEditor).toHaveText('nothing dropped')
    await expect(panel.editorMentions()).toHaveCount(0)
  })

  test('a pasted link to an entity becomes a mention, with text around it stays text', async ({
    page,
    api,
    projectName,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { lighting, fxsim } = await setup(api, projectName)
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    await overview.expand('sq020')
    await overview.expand('sh030')
    const link = await (await overview.openDetails('fxsim')).copyLink()
    await overview.expand('sq010')
    await overview.expand('sh010')
    const panel = await overview.openDetails('lighting')
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Same as ')
    await panel.paste(link)
    await expect(panel.editorMentions()).toHaveText(['@sh030/fxsim'])
    await panel.submitComment()

    await expect(panel.reference('Same as', 'sh030/fxsim')).toBeVisible()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Same as [sh030/fxsim](task:${fxsim.id})`])
    await expect
      .poll(mentionsOf(api, projectName, fxsim.id))
      .toEqual([{ referenceType: 'mention', origin: 'lighting' }])

    await panel.paste(`see ${link} please`)
    await expect(panel.commentEditor).toHaveText(`see ${link} please`)
    await expect(panel.editorMentions()).toHaveCount(0)
  })

  test('the description editor offers the same nearby mentions', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, comp } = await setup(api, projectName)
    const panel = await openLighting(page, projectName)
    await panel.openTab('details')
    await panel.description.click()
    const editor = panel.description.locator('[contenteditable="true"]')
    await expect(editor).toBeFocused()

    await editor.pressSequentially('@fxsim')
    await expect(editor).toHaveText('@fxsim')
    await expect(panel.mentionOptions).toHaveCount(0)
    await clear(editor)

    await editor.pressSequentially('Comp it like ')
    await panel.mention('comp', 'sh010 - comp', editor)
    await expect(editor).toHaveText(/^Comp it like @sh010\/comp\s*$/)
    await panel.root.getByRole('button', { name: 'Save', exact: true }).click()

    await expect
      .poll(async () => (await api.getTask(projectName, lighting.id)).attrib.description)
      .toBe(`Comp it like [sh010/comp](task:${comp.id})`)
  })
})

test.describe('mention picker with the Power Pack', () => {
  let version: string | undefined

  // new entities reach the project search a few seconds after they are created
  const searchable = (api: AyonApi, projectName: string, query: string, entityId: string) =>
    expect
      .poll(
        async () =>
          (
            await api.get(`/api/addons/powerpack/${version}/projects/${projectName}/search`, {
              q: query,
            })
          ).results.map((r: { entityId: string }) => r.entityId),
        { timeout: 30_000 },
      )
      .toContain(entityId)

  test.beforeEach(async ({ api }) => {
    const reason = await powerSearchUnavailable(api)
    test.skip(!!reason, reason)
    version = (await pagePowerPack(api)).version
  })

  test('a mention button picks a folder, the comment links it and shows in its feed', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, sh020 } = await setup(api, projectName)
    await searchable(api, projectName, 'sh020', sh020.id)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Same light as ')
    await panel.newCommentBox.getByRole('button', { name: 'Mention folder' }).click()
    await panel.commentEditor.pressSequentially('sh02')
    await panel.mentionOptions.filter({ hasText: /sh020.*Folder$/ }).click()
    await expect(panel.commentEditor).toHaveText(/^Same light as @sh020\s*$/)
    await panel.submitComment()

    await expect(panel.reference('Same light as', 'sh020')).toBeVisible()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Same light as [sh020](folder:${sh020.id})`])
    await expect
      .poll(mentionsOf(api, projectName, sh020.id))
      .toEqual([{ referenceType: 'mention', origin: 'lighting' }])
  })

  test('"Search project…" opens the project search with the typed text', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, fxsim } = await setup(api, projectName)
    await searchable(api, projectName, 'fxsim', fxsim.id)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Check @fxsim')
    await expect(panel.mentionOptions.last()).toHaveText(/Search project…$/)
    await panel.mentionOptions.last().click()
    const picker = dialog(page, 'Find in project')
    await expect(picker.getByRole('combobox', { name: 'Search' })).toHaveValue('fxsim')
    await picker
      .getByRole('listbox', { name: 'Results' })
      .getByRole('option')
      .filter({ hasText: 'fxsim' })
      .first()
      .dblclick()
    await expect(picker).toBeHidden()

    await expect(panel.editorMentions().filter({ hasText: '@sh030/fxsim' })).toBeVisible()
    await panel.submitComment()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Check [sh030/fxsim](task:${fxsim.id})`])
  })

  test('"Search project…" browses folders, then their tasks and products, then versions', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, farVersion } = await setup(api, projectName)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Like @')
    // nothing typed: no suggestions, only the project search, picked so Enter opens it
    await expect(panel.mentionOptions).toHaveText([/Search project…$/])
    await expect(page.getByText('Type to search across the project')).toBeVisible()
    await page.keyboard.press('Enter')
    const picker = dialog(page, 'Find in project')
    // it opens on the project search, the field focused
    await expect(picker.getByRole('combobox', { name: 'Search' })).toBeFocused()
    await picker.getByRole('button', { name: 'Browse project' }).first().click()
    const column = (title: string) =>
      picker.locator('.table-list-header, header').filter({ hasText: title })
    // only the folders until a folder is selected
    await expect(column('Tasks')).toHaveCount(0)

    await picker.getByRole('row', { name: /sq020/ }).locator('.expander').click()
    await picker.getByRole('row', { name: /sh030/ }).click()
    await expect(picker.getByRole('row', { name: /fxsim/ })).toBeVisible()
    await picker.getByRole('row', { name: /renderFar/ }).click()
    // a product only opens its versions
    await expect(picker.getByRole('button', { name: /^Select version/ })).toBeDisabled()
    await picker.getByRole('row', { name: /v001/ }).click()
    await picker.getByRole('button', { name: /^Select (1 )?version/ }).click()
    await expect(picker).toBeHidden()

    await expect(panel.editorMentions().filter({ hasText: '@sh030/renderFar/v001' })).toBeVisible()
    await panel.submitComment()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Like [sh030/renderFar/v001](version:${farVersion.id})`])
  })

  test('Escape in the browsed picker closes only the picker, the description stays in edit', async ({
    page,
    api,
    projectName,
  }) => {
    await setup(api, projectName)
    const panel = await openLighting(page, projectName)
    await panel.openTab('details')
    await panel.description.click()
    const editor = panel.description.locator('[contenteditable="true"]')
    await editor.pressSequentially('Draft @')
    await panel.mentionOptions.last().click()
    const picker = dialog(page, 'Find in project')
    await picker.getByRole('button', { name: 'Browse project' }).first().click()
    await picker.getByRole('row', { name: /sq020/ }).click()
    await page.keyboard.press('Escape')

    await expect(picker).toBeHidden()
    await expect(panel.root).toBeVisible()
    await expect(editor).toContainText('Draft')
  })

  test('deselecting a folder deselects its hidden task', async ({ page, api, projectName }) => {
    await setup(api, projectName)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()
    await panel.commentEditor.pressSequentially('Like @')
    await panel.mentionOptions.last().click()
    const picker = dialog(page, 'Find in project')
    await picker.getByRole('button', { name: 'Browse project' }).first().click()

    await picker.getByRole('row', { name: /sq020/ }).locator('.expander').click()
    // the folder column comes first; the task rows name their folder too
    const sh030 = picker.getByRole('row', { name: /sh030/ }).first()
    await sh030.click()
    await picker.getByRole('row', { name: /fxsim/ }).click()
    await expect(picker.getByRole('button', { name: 'Select 1 task' })).toBeEnabled()
    await sh030.click()

    await expect(picker.getByRole('row', { name: /fxsim/ })).toHaveCount(0)
    await expect(picker.getByRole('button', { name: 'Select 1 task' })).toHaveCount(0)
  })

  test('dragging rows by their icon from the overview mentions them', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, comp } = await setup(api, projectName)
    const overview = new OverviewPage(page)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Like ')
    await overview.entityIcon('comp').dragTo(panel.commentEditor)
    await expect(panel.editorMentions()).toHaveText(['@sh010/comp'])
    await panel.submitComment()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Like [sh010/comp](task:${comp.id})`])

    // several selected rows: the panel follows the selection, its comment box takes them all
    await overview.selectRow('comp')
    await overview.nameCell('sh020').click({ modifiers: ['ControlOrMeta'] })
    const selection = new DetailsPanel(page)
    if (!(await selection.commentEditor.isVisible())) await selection.openCommentBox()
    await clear(selection.commentEditor)
    await overview.entityIcon('sh020').dragTo(selection.commentEditor)
    await expect(selection.editorMentions()).toHaveText(['@sh010/comp', '@sh020'])
  })

  test('two characters also offer far entities, after the nearby ones and five at most', async ({
    page,
    api,
    projectName,
  }) => {
    const { sq020 } = await setup(api, projectName)
    let last = ''
    for (const name of ['sh031', 'sh032', 'sh033', 'sh034']) {
      const folder = await api.createFolder(projectName, {
        name,
        folderType: 'Shot',
        parentId: sq020.id,
      })
      last = (await api.createTask(projectName, { folderId: folder.id, name: 'comp' })).id
    }
    await searchable(api, projectName, 'sh034 comp', last)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    // two characters already search the project
    await panel.commentEditor.pressSequentially('@co')
    await expect(panel.mentionOptions.filter({ hasText: /sh03\d - comp/ }).first()).toBeVisible()
    await panel.commentEditor.pressSequentially('mp')
    await expect(panel.commentEditor).toHaveText('@comp')
    await expect(panel.mentionOptions.filter({ hasText: /sh03\d - comp/ }).first()).toBeVisible()
    // the last option is "Search project…"
    const names = (await panel.mentionOptionNames()).filter(
      (name) => !/Search project…$/.test(name),
    )
    expect(names.length).toBeLessThanOrEqual(4)
    expect(names[0]).toMatch(/ sh010 - comp /)
    expect(names.slice(1), names.join(', ')).toEqual(
      names.slice(1).map(() => expect.stringMatching(/sh03\d - comp/)),
    )
  })

  test('several words find a far version, picking it writes its folder, product and version', async ({
    page,
    api,
    projectName,
  }) => {
    const { lighting, farVersion } = await setup(api, projectName)
    await searchable(api, projectName, 'renderFar', farVersion.id)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('Like ')
    await panel.mention('sh030 renderFar v1', 'renderFar - v001')
    await expect(panel.commentEditor).toHaveText(/^Like @sh030\/renderFar\/v001\s*$/)
    await panel.submitComment()

    await expect(panel.reference('Like', 'sh030/renderFar/v001')).toBeVisible()
    await expect
      .poll(bodies(api, projectName, lighting.id))
      .toEqual([`Like [sh030/renderFar/v001](version:${farVersion.id})`])
    await expect
      .poll(mentionsOf(api, projectName, farVersion.id))
      .toContainEqual({ referenceType: 'mention', origin: 'lighting' })
  })

  test('a mention button narrows the project search to its type', async ({
    page,
    api,
    projectName,
  }) => {
    const { sh030, farVersion } = await setup(api, projectName)
    await searchable(api, projectName, 'sh030', sh030.id)
    await searchable(api, projectName, 'renderFar', farVersion.id)
    const panel = await openLighting(page, projectName)
    await panel.openCommentBox()

    await panel.commentEditor.pressSequentially('@sh030')
    await expect(panel.mentionOptions.filter({ hasText: /sh030.*Folder$/ })).toBeVisible()

    await clear(panel.commentEditor)
    await panel.newCommentBox.getByRole('button', { name: 'Mention task' }).click()
    await panel.commentEditor.pressSequentially('sh030')
    await expect(panel.mentionOption('sh030 - fxsim')).toBeVisible()
    await expect.poll(async () => [...new Set(await panel.mentionOptionTypes())]).toEqual(['Task'])

    await clear(panel.commentEditor)
    await panel.newCommentBox.getByRole('button', { name: 'Mention version' }).click()
    await panel.commentEditor.pressSequentially('renderFar')
    await expect(panel.mentionOption('renderFar - v001')).toBeVisible()
    await expect
      .poll(async () => [...new Set(await panel.mentionOptionTypes())])
      .toEqual(['Version'])
  })
})
