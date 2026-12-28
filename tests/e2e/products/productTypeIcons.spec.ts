import { expect, test } from '../fixtures'

test.describe('product type icons in the grid', () => {
  for (const showProducts of [true, false]) {
    test(`${showProducts ? 'product' : 'version'} cards use the project anatomy`, async ({
      page,
      api,
      projectName,
    }) => {
      await api.updateProjectAnatomy(projectName, (anatomy) => {
        const productTypes = anatomy.product_base_types
        productTypes.default = { ...productTypes.default, icon: 'bug_report' }
        productTypes.definitions = productTypes.definitions.map((type: Record<string, any>) =>
          type.name === 'render' ? { ...type, icon: 'rocket_launch' } : type,
        )
        return anatomy
      })
      const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
      for (const [name, productType] of [
        ['renderMain', 'render'],
        ['fxMain', 'unlistedfx'],
      ]) {
        const product = await api.createProduct(projectName, {
          folderId: shot.id,
          name,
          productType,
        })
        await api.createVersion(projectName, { productId: product.id, version: 1 })
      }
      await api.setWorkingViewSettings('versions', projectName, { showGrid: true, showProducts })

      await page.goto(`/projects/${projectName}/products`)
      const card = (name: string) => page.locator('.entity-card').filter({ hasText: name })

      await expect(card('renderMain')).toContainText('rocket_launch', { timeout: 30_000 })
      await expect(card('fxMain')).toContainText('bug_report')
    })
  }
})
