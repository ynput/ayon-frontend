import { expect, test } from '../fixtures'
import { expectRowSelection, menuItem } from '@ynput/ayon-e2e'

test.describe('addons manager', () => {
  test.afterEach(async ({ page }) => {
    // the page asks again when another test saves a bundle, also while this one ends
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('the menu of an addon that is not selected acts on that addon', async ({ page, api }) => {
    const { addons } = await api.get('/api/addons')
    test.skip(addons.length < 2, 'needs two installed addons')
    const [selectedName, otherName] = addons.map((a: any) => a.name)
    await page.goto('/settings/addons')
    const addonRow = (name: string) =>
      page
        .getByRole('grid', { name: 'Addons' })
        .getByRole('row')
        .filter({ has: page.getByRole('gridcell', { name, exact: true }) })
    const selected = addonRow(selectedName)
    const other = addonRow(otherName)
    await selected.click()
    await expectRowSelection([selected])

    await other.click({ button: 'right' })

    await expect(menuItem(page, 'View in market')).toBeVisible()
    await expectRowSelection([selected], [other])
    await menuItem(page, 'View in market').click()
    await expect(page).toHaveURL(new RegExp(`/market\\?selected=${otherName}$`))
  })

  test('the versions of all selected addons show', async ({ page }) => {
    // addons are studio wide, so only the page sees these; their names sort before the server's
    const names = ['00_e2e_a', '00_e2e_b', '00_e2e_c', '00_e2e_d']
    await page.route(
      (url) => url.pathname === '/api/addons',
      async (route) => {
        const response = await route.fetch()
        const data = await response.json()
        data.addons.push(
          ...names.map((name) => ({
            name,
            title: name,
            addonType: 'server',
            versions: { '1.0.0': {}, '1.1.0': {} },
          })),
        )
        await route.fulfill({ response, json: data })
      },
    )
    await page.goto('/settings/addons')
    const [a, b, c] = names.map((name) =>
      page
        .getByRole('grid', { name: 'Addons' })
        .getByRole('row')
        .filter({ has: page.getByRole('gridcell', { name, exact: true }) }),
    )
    const versions = page
      .getByRole('grid', { name: 'Versions' })
      .getByRole('gridcell', { name: /^00_e2e_/ })

    await a.click()
    await expect(versions).toHaveText(['00_e2e_a 1.1.0', '00_e2e_a 1.0.0'])

    await c.click({ modifiers: ['Shift'] })
    await expectRowSelection([a, b, c])
    await expect(versions).toHaveCount(6)

    await b.click({ modifiers: ['ControlOrMeta'] })
    await expectRowSelection([a, c], [b])
    await expect(versions).toHaveCount(4)
    await expect(versions.filter({ hasText: '00_e2e_b' })).toHaveCount(0)
  })

  test('an addon shows its versions, a version its bundles, and a bundle opens', async ({
    page,
  }) => {
    // addons and bundles are studio wide, so only the page sees these
    const addon = '00_e2e_addon'
    const answers: Record<string, (data: any) => void> = {
      '/api/addons': (data) =>
        data.addons.push({
          name: addon,
          title: addon,
          addonType: 'server',
          versions: { '1.0.0': {}, '1.1.0': {} },
        }),
      '/api/bundles': (data) =>
        data.bundles.push(
          ...Object.entries({ e2e_first: '1.0.0', e2e_second: '1.0.0', e2e_newer: '1.1.0' }).map(
            ([name, version]) => ({
              name,
              createdAt: new Date().toISOString(),
              addons: { [addon]: version },
            }),
          ),
        ),
    }
    await page.route(
      (url) => url.pathname in answers,
      async (route) => {
        if (route.request().method() !== 'GET') return route.abort()
        const response = await route.fetch()
        const data = await response.json()
        answers[new URL(route.request().url()).pathname](data)
        await route.fulfill({ response, json: data })
      },
    )
    const row = (grid: string, name: string) =>
      page
        .getByRole('grid', { name: grid })
        .getByRole('row')
        .filter({ has: page.getByRole('gridcell', { name, exact: true }) })
    await page.goto('/settings/addons')
    await expect(page.getByText('Select an addon to see its versions')).toBeVisible()

    await row('Addons', addon).click()
    await expect(page.getByText('Select a version to see its bundles')).toBeVisible()
    await row('Versions', `${addon} 1.0.0`).click()
    await expect(row('Bundles', 'e2e_first')).toBeVisible()
    await expect(row('Bundles', 'e2e_second')).toBeVisible()
    await expect(row('Bundles', 'e2e_newer')).toBeHidden()

    await row('Versions', `${addon} 1.1.0`).click()
    await expect(row('Bundles', 'e2e_newer')).toBeVisible()
    await expect(row('Bundles', 'e2e_first')).toBeHidden()

    await row('Bundles', 'e2e_newer').click({ button: 'right' })
    await menuItem(page, 'View bundle').click()
    await expect(page).toHaveURL(/\/settings\/bundles/)
    const opened = page
      .getByRole('grid', { name: 'Bundles' })
      .getByRole('row')
      .filter({ has: page.getByText('e2e_newer', { exact: true }) })
    await expectRowSelection([opened])

    await page.goBack()
    await row('Versions', `${addon} 1.0.0`).click({ button: 'right' })
    await menuItem(page, 'View in market').click()
    await expect(page).toHaveURL(new RegExp(`/market\\?selected=${addon}$`))
  })
})
