import { expect, test } from '../fixtures'
import { expectRowSelection, menuItem } from '@ynput/ayon-e2e'

test.describe('addons manager', () => {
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
})
