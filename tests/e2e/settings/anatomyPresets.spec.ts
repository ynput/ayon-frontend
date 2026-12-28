import { expect, test } from '../fixtures'
import { menuItem, toast, uniqueName } from '@ynput/ayon-e2e'
import { AnatomyPresetsPage } from '../pages/AnatomyPresetsPage'
import { Splitter } from '../pages/Splitter'
import { answerConfirm, expectConfirm, recordChanges } from '../support/confirm'

test.describe('anatomy presets', () => {
  test('save the default anatomy as a new preset', async ({ page, api }) => {
    const name = uniqueName('preset')
    try {
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()

      await presets.saveAsNewPreset(name)

      await expect(presets.row(name)).toBeVisible()
      await expect
        .poll(async () => (await api.listAnatomyPresets()).find((p) => p.name === name))
        .toMatchObject({ name, primary: false })
      const preset = await api.get(`/api/anatomy/presets/${name}`)
      const builtin = await api.get('/api/anatomy/presets/__builtin__')
      expect(preset.folder_types.map((t: any) => t.name)).toEqual(
        builtin.folder_types.map((t: any) => t.name),
      )
    } finally {
      await api.deleteAnatomyPreset(name)
    }
  })

  test('rename a preset', async ({ page, api }) => {
    const name = uniqueName('preset')
    const newName = uniqueName('renamed')
    await api.createAnatomyPreset(name)
    try {
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()

      await presets.renamePreset(name, newName)

      await expect(presets.row(newName)).toBeVisible()
      await expect(presets.row(name)).toBeHidden()
      await expect
        .poll(async () => (await api.listAnatomyPresets()).map((p) => p.name))
        .toContain(newName)
      expect((await api.listAnatomyPresets()).map((p) => p.name)).not.toContain(name)
    } finally {
      await api.deleteAnatomyPreset(name)
      await api.deleteAnatomyPreset(newName)
    }
  })

  test('the rename dialog starts with the current preset name', async ({ page, api }) => {
    const name = uniqueName('preset')
    await api.createAnatomyPreset(name)
    try {
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()

      const nameDialog = await presets.openRenameDialog(name)

      await expect(nameDialog.getByPlaceholder('New preset name')).toHaveValue(name)
    } finally {
      await api.deleteAnatomyPreset(name)
    }
  })

  test('"Set as primary" is disabled for the primary preset', async ({ page, api }) => {
    const name = uniqueName('preset')
    await api.createAnatomyPreset(name)
    try {
      // make the page see no preset as primary (so the built-in default is) without changing the studio
      await page.route('**/api/anatomy/presets', async (route) => {
        if (route.request().method() !== 'GET') return route.continue()
        const response = await route.fetch()
        const { presets: list }: { presets: { primary: boolean }[] } = await response.json()
        await route.fulfill({
          response,
          json: { presets: list.map((p) => ({ ...p, primary: false })) },
        })
      })
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()
      const builtIn = presets.row('AYON default (read only)')
      await expect(builtIn).toHaveAttribute('aria-selected', 'true')
      await expect(builtIn).toContainText('Primary')

      await expect(presets.setAsPrimaryButton).toBeDisabled()

      await presets.select(name)
      await expect(presets.setAsPrimaryButton).toBeEnabled()
    } finally {
      await api.deleteAnatomyPreset(name)
    }
  })

  test('set a preset as primary', async ({ page, api }) => {
    const name = uniqueName('preset')
    const other = uniqueName('preset')
    await api.createAnatomyPreset(name)
    await api.createAnatomyPreset(other)
    try {
      // the primary preset is studio wide, so only the page sees it change
      let primary = other
      await page.route('**/api/anatomy/presets', async (route) => {
        const response = await route.fetch()
        const { presets: list }: { presets: { name: string }[] } = await response.json()
        await route.fulfill({
          response,
          json: { presets: list.map((p) => ({ ...p, primary: p.name === primary })) },
        })
      })
      await page.route('**/api/anatomy/presets/*/primary', async (route) => {
        expect(route.request().method()).toBe('POST')
        primary = new URL(route.request().url()).pathname.split('/').at(-2)!
        await route.fulfill({ json: {} })
      })
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()
      await expect(presets.row(other)).toContainText('Primary')
      await expect(presets.row(name)).not.toContainText('Primary')

      await presets.select(name)
      await presets.setAsPrimaryButton.click()
      await expect(toast(page, `Preset ${name} set as primary`)).toBeVisible()
      await expect(presets.row(name)).toContainText('Primary')
      await expect(presets.row(other)).not.toContainText('Primary')
      await expect(presets.setAsPrimaryButton).toBeDisabled()

      // the menu sets a preset that is not selected
      await presets.row(other).click({ button: 'right' })
      await menuItem(page, 'Set as primary').click()
      await expect(presets.row(other)).toContainText('Primary')
      await expect(presets.row(name)).not.toContainText('Primary')
    } finally {
      await api.deleteAnatomyPreset(name)
      await api.deleteAnatomyPreset(other)
    }
  })

  test('search the presets, and the width of the list is kept after a reload', async ({
    page,
    api,
  }) => {
    const name = uniqueName('find')
    await api.createAnatomyPreset(name)
    try {
      const presets = new AnatomyPresetsPage(page)
      const builtIn = presets.row('AYON default (read only)')
      await presets.goto()
      await presets.search(name.toUpperCase())
      await expect(presets.row(name)).toBeVisible()
      await expect(builtIn).toBeHidden()
      await presets.search('')
      await expect(builtIn).toBeVisible()

      const splitter = new Splitter(page, page.getByRole('grid', { name: 'Anatomy presets' }))
      const { first: width } = await splitter.widths()
      await splitter.drag(100)
      await expect.poll(async () => (await splitter.widths()).first).toBeGreaterThan(width + 50)
      const { first: dragged } = await splitter.widths()
      await page.reload()
      await expect(builtIn).toBeVisible()
      await expect.poll(async () => (await splitter.widths()).first).toBeCloseTo(dragged, 0)
    } finally {
      await api.deleteAnatomyPreset(name)
    }
  })

  test('delete a preset', async ({ page, api }) => {
    const name = uniqueName('preset')
    await api.createAnatomyPreset(name)
    try {
      const presets = new AnatomyPresetsPage(page)
      await presets.goto()
      const changes = recordChanges(page, /\/anatomy\/presets/)

      await presets.askDeletePreset(name)
      await expectConfirm(page, {
        header: `Delete Preset: ${name}`,
        message: 'This cannot be undone',
        cancel: 'Cancel',
        confirm: 'Delete',
      })
      await answerConfirm(page, 'Escape')
      await expect(presets.row(name)).toBeVisible()
      expect((await api.listAnatomyPresets()).map((p) => p.name)).toContain(name)
      expect(changes).toEqual([])

      await presets.deletePreset(name)

      await expect(presets.row(name)).toBeHidden()
      await expect
        .poll(async () => (await api.listAnatomyPresets()).map((p) => p.name))
        .not.toContain(name)
    } finally {
      await api.deleteAnatomyPreset(name)
    }
  })
})
