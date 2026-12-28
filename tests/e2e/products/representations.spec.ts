import { expect, test } from '../fixtures'
import { DetailsPanel } from '../pages/DetailsPanel'
import { ProductsPage } from '../pages/ProductsPage'
import { dialog, menuItem } from '@ynput/ayon-e2e'

test.describe('representations of the selected versions', () => {
  test('one version lists its representations, several versions are grouped', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const product = await api.createProduct(projectName, { folderId: folder.id, name: 'plate' })
    const files = (version: number, ext: string, count: number) =>
      Array.from({ length: count }, (_, i) => `{root[work]}/sh010/v${version}/plate.${i}.${ext}`)
    const exrIds: Record<number, string> = {}
    for (const version of [1, 2]) {
      const { id: versionId } = await api.createVersion(projectName, {
        productId: product.id,
        version,
      })
      exrIds[version] = await api.createRepresentation(projectName, {
        versionId,
        name: 'exr',
        files: files(version, 'exr', version + 1),
      })
      await api.createRepresentation(projectName, {
        versionId,
        name: 'mov',
        files: files(version, 'mov', 1),
      })
    }

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('plate - v001')
    const panel = new DetailsPanel(page)
    await panel.openTab('files')
    const rows = panel.root.getByRole('row')
    const row = (...texts: string[]) =>
      texts.reduce((found, hasText) => found.filter({ hasText }), rows)

    await expect(rows).toHaveCount(2)
    await expect(row('exr', '2 files')).toBeVisible()
    await expect(row('mov', '1 file')).toBeVisible()

    // each representation is a group of versions
    await products.cell('plate - v002', '__row_selection__').click()
    await expect(rows).toHaveCount(6)
    await expect(row('v001', '2 files')).toBeVisible()
    await expect(row('v002', '3 files')).toBeVisible()
    await expect(row('v002', '1 file')).toBeVisible()

    await row('v002', '3 files').click({ button: 'right' })
    await menuItem(page, 'Representation detail').click()
    const detail = dialog(page, 'representation detail')
    await expect(detail).toContainText(exrIds[2])
    await detail.getByRole('button', { name: 'close', exact: true }).click()
    await expect(detail).toBeHidden()

    // a click on a group closes it, the other one stays open
    await row('exr').click()
    await expect(rows).toHaveCount(4)
    await expect(row('v002', '3 files')).toBeHidden()
    await expect(row('v002', '1 file')).toBeVisible()
    await row('exr').click()
    await expect(rows).toHaveCount(6)

    await panel.root.getByRole('button', { name: 'unfold_less', exact: true }).click()
    await expect(rows).toHaveCount(2)
    await expect(row('exr')).toBeVisible()
    await expect(row('mov')).toBeVisible()
    await panel.root.getByRole('button', { name: 'unfold_more', exact: true }).click()
    await expect(rows).toHaveCount(6)

    // now each version is a group of representations
    await panel.root.getByRole('button', { name: /^Group by/ }).click()
    await page.locator('.options').getByText('Version', { exact: true }).click()
    await expect(row('v001')).toHaveCount(1)
    await expect(row('v002')).toHaveCount(1)
    await expect(row('exr')).toHaveCount(2)
    await expect(row('exr', '3 files')).toBeVisible()
  })
})
