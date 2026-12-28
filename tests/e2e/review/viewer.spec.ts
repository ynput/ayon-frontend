import { expect, test } from '../fixtures'
import { menuItem } from '@ynput/ayon-e2e'
import { MEDIA } from '../media'
import { DetailsPanel } from '../pages/DetailsPanel'
import { HierarchySlicer } from '../pages/HierarchySlicer'
import { OverviewPage } from '../pages/OverviewPage'
import { ProductsPage } from '../pages/ProductsPage'
import { ViewerPage } from '../pages/ViewerPage'
import { seedReviewVersions } from './seed'

test.describe('viewer', () => {
  test('sets the frame thumbnail only on the chosen entities', async ({
    page,
    api,
    projectName,
  }) => {
    const folder = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: 'layout',
      taskType: 'Layout',
    })
    const product = await api.createProduct(projectName, {
      folderId: folder.id,
      name: 'renderMain',
    })
    const version = await api.createVersion(projectName, { productId: product.id, taskId: task.id })
    const { fileId } = await api.uploadReviewable(projectName, version.id, MEDIA.navyVideo.path)
    const versionWithoutTask = await api.createVersion(projectName, {
      productId: product.id,
      version: 2,
    })
    const secondFile = await api.uploadReviewable(
      projectName,
      versionWithoutTask.id,
      MEDIA.navyVideo.path,
    )

    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectShown(fileId, MEDIA.navyVideo)
    await viewer.pause()
    await viewer.goToFrame(87)

    const thumbnailIds = async () => ({
      version: (await api.getVersion(projectName, version.id)).thumbnailId,
      folder: (await api.getFolder(projectName, folder.id)).thumbnailId,
      task: (await api.getTask(projectName, task.id)).thumbnailId,
    })
    let before = await thumbnailIds()
    for (const [label, updated] of [
      ['Version', { version: true, folder: false, task: false }],
      ['Folder', { version: false, folder: true, task: false }],
      ['Task', { version: false, folder: false, task: true }],
      ['Version, Folder and Task', { version: true, folder: true, task: true }],
    ] as const) {
      await viewer.canvas.click({ button: 'right' })
      await expect(menuItem(page, 'Set thumbnail')).not.toHaveClass(/\bdisabled\b/)
      await menuItem(page, 'Set thumbnail').hover()
      await menuItem(page, label).click()
      if (label === 'Version')
        await expect(page.getByText('Thumbnail set from frame 87')).toBeVisible()
      await expect
        .poll(async () => {
          const after = await thumbnailIds()
          return {
            version: after.version !== before.version,
            folder: after.folder !== before.folder,
            task: after.task !== before.task,
          }
        })
        .toEqual(updated)
      before = await thumbnailIds()
    }

    await viewer.selectVersion('v002')
    await viewer.expectShown(secondFile.fileId, MEDIA.navyVideo)
    await viewer.canvas.click({ button: 'right' })
    await menuItem(page, 'Set thumbnail').hover()
    await expect(menuItem(page, 'Task')).toHaveClass(/\bdisabled\b/)
    await expect(menuItem(page, 'Version, Folder and Task')).toHaveClass(/\bdisabled\b/)
  })

  test('a version opens in the viewer from the products page and its video plays', async ({
    page,
    api,
    projectName,
  }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [[{ media: MEDIA.navyVideo }]])
    const products = new ProductsPage(page)
    await products.goto(projectName)

    await products.openInViewer('renderMain - v001')

    const viewer = new ViewerPage(page)
    await viewer.expectOpen()
    await viewer.expectVersion('v001')
    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.navyVideo)
    await expect(viewer.totalFrames).toHaveText(String(MEDIA.navyVideo.frames))

    await viewer.pause()

    await page.keyboard.press('Home')
    await viewer.expectFrame(1)

    await viewer.playButton.click()
    await viewer.expectPlaying(true)
    await expect.poll(() => viewer.currentFrame()).toBeGreaterThan(12)
    await viewer.pause()

    await page.keyboard.press('Escape')
    await expect(viewer.root).toBeHidden()
  })

  test('an image opens in the viewer from the version details panel', async ({
    page,
    api,
    projectName,
  }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [[{ media: MEDIA.stillImage }]])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openDetails('renderMain - v001')
    const panel = new DetailsPanel(page)
    await panel.expectOpenFor('renderMain')

    await ViewerPage.openFromThumbnail(panel, v1.id)

    const viewer = new ViewerPage(page)
    await viewer.expectOpen()
    await viewer.expectVersion('v001')
    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.stillImage)
  })

  test('switch between the versions of a product', async ({ page, api, projectName }) => {
    const {
      versions: [v1, v2],
    } = await seedReviewVersions(api, projectName, [
      [{ media: MEDIA.navyVideo }],
      [{ media: MEDIA.greenVideo }],
    ])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectVersion('v001')
    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.navyVideo)

    // playback starting closes open dropdowns
    await viewer.pause()

    await viewer.selectVersion('v002')

    await viewer.expectShown(v2.reviewables[0].fileId, MEDIA.greenVideo)

    await viewer.selectVersion('v001')

    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.navyVideo)
  })

  test('switch between the reviewables of a version', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [
      [
        { media: MEDIA.navyVideo, label: 'main' },
        { media: MEDIA.stillImage, label: 'still' },
      ],
    ])
    const [video, still] = v1.reviewables
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectOpen()
    await expect(viewer.reviewableCards).toHaveCount(2)

    await viewer.reviewableCard(still.fileId).click()

    await expect(viewer.reviewableCard(still.fileId)).toHaveClass(/selected/)
    await viewer.expectShown(still.fileId, MEDIA.stillImage)

    await viewer.reviewableCard(video.fileId).click()

    await expect(viewer.reviewableCard(video.fileId)).toHaveClass(/selected/)
    await viewer.expectShown(video.fileId, MEDIA.navyVideo)

    await page.keyboard.press('s')

    await expect(viewer.reviewableCard(still.fileId)).toHaveClass(/selected/)
    await viewer.expectShown(still.fileId, MEDIA.stillImage)
  })

  test('play, pause and step frames with the keyboard', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [[{ media: MEDIA.navyVideo }]])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.navyVideo)
    await viewer.expectPlaying(true)
    await expect.poll(() => viewer.currentFrame()).toBeGreaterThan(1)

    await page.keyboard.press('k')
    await viewer.expectPlaying(false)
    await viewer.goToFrame(100)

    await page.keyboard.press('ArrowRight')
    await viewer.expectFrame(101)
    await page.keyboard.press('ArrowLeft')
    await viewer.expectFrame(100)
    await page.keyboard.press('ArrowLeft')
    await viewer.expectFrame(99)

    await page.keyboard.press('k')
    await viewer.expectPlaying(true)
  })

  test('space opens a grid card in the viewer and pauses it after stepping to the next card', async ({
    page,
    api,
    projectName,
  }) => {
    const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
    const fileIds: string[] = []
    for (const name of ['renderA', 'renderB']) {
      const product = await api.createProduct(projectName, { folderId: shot.id, name })
      const version = await api.createVersion(projectName, { productId: product.id, version: 1 })
      fileIds.push(
        (await api.uploadReviewable(projectName, version.id, MEDIA.navyVideo.path)).fileId,
      )
    }
    await api.setWorkingViewSettings('versions', projectName, {
      showGrid: true,
      showProducts: false,
      latestPerFolder: false,
    })
    await page.goto(`/projects/${projectName}/products`)
    await page.locator('.grid-item .entity-card').getByText('renderA').click()

    await page.keyboard.press(' ')

    const viewer = new ViewerPage(page)
    await viewer.expectShown(fileIds[0], MEDIA.navyVideo)
    await viewer.expectPlaying(true)

    await page.keyboard.press('ArrowDown')

    await viewer.expectShown(fileIds[1], MEDIA.navyVideo)
    await viewer.expectPlaying(true)
    await expect.poll(() => viewer.currentFrame()).toBeGreaterThan(12)

    await page.keyboard.press(' ')

    await viewer.expectPlaying(false)
    expect(await viewer.currentFrame()).toBeGreaterThan(12)
    await viewer.expectShown(fileIds[1], MEDIA.navyVideo)
  })

  test('go to start and end with Shift+A / Shift+D keeps the version', async ({
    page,
    api,
    projectName,
  }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [
      [{ media: MEDIA.navyVideo }],
      [{ media: MEDIA.greenVideo }],
    ])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectVersion('v001')
    await viewer.expectShown(v1.reviewables[0].fileId, MEDIA.navyVideo)
    await viewer.pause()
    await viewer.goToFrame(120)

    await page.keyboard.press('Shift+D')

    await viewer.expectFrame(MEDIA.navyVideo.frames!)
    await viewer.expectVersion('v001')

    await page.keyboard.press('Shift+A')

    await viewer.expectFrame(1)
    await viewer.expectVersion('v001')
  })

  test('theater mode stays on when the viewer is opened again', async ({
    page,
    api,
    projectName,
  }) => {
    await seedReviewVersions(api, projectName, [[{ media: MEDIA.stillImage }]])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectVersion('v001')

    await viewer.theaterButton.click()
    await expect(viewer.details.root).toBeHidden()
    await page.keyboard.press('Escape')
    await expect(viewer.root).toBeHidden()

    await products.openInViewer('renderMain - v001')

    await expect(viewer.canvas).toBeVisible()
    await expect(viewer.details.root).toBeHidden()
    await viewer.theaterButton.click()
    await viewer.expectVersion('v001')
  })

  test('a comparison opens again after a reload', async ({ page, api, projectName }) => {
    const {
      versions: [v1, v2],
    } = await seedReviewVersions(api, projectName, [
      [{ media: MEDIA.navyVideo }],
      [{ media: MEDIA.greenVideo }],
    ])
    const query = new URLSearchParams([
      ['project_name', projectName],
      ['viewer_version', v1.id],
      ['viewer_version', v2.id],
      ['viewer_compare', 'true'],
    ])
    await page.goto(`/projects/${projectName}/products?${query}`)
    const viewer = new ViewerPage(page)
    await viewer.expectVersion('v001')

    await page.reload()

    await viewer.expectVersion('v001')
    await page.keyboard.press('Escape')
    await expect(viewer.root).toBeHidden()
    expect(new URL(page.url()).searchParams.has('viewer_compare')).toBe(false)
  })
  test('a selection over the limit shows a message instead of loading', async ({
    page,
    api,
    projectName,
  }) => {
    for (let i = 1; i <= 21; i++) {
      const name = `sh${String(i).padStart(2, '0')}`
      await api.createFolder(projectName, { name, folderType: 'Shot' })
    }
    const overview = new OverviewPage(page)
    await overview.goto(projectName)
    // root folders are not sorted by name, so select from the first row down
    await page.locator('td.name').first().click()
    for (let i = 1; i < 21; i++) await page.keyboard.press('Shift+ArrowDown')
    await expect(page.locator('td.name.selected')).toHaveCount(21)

    await page.keyboard.press(' ')

    const viewer = new ViewerPage(page)
    await expect(viewer.root.getByText('Too many clips for the viewer (21 / max 20)')).toBeVisible()
    await expect(viewer.root.getByRole('button', { name: 'Open in review session' })).toBeVisible()
    await expect(viewer.canvas).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(viewer.root).toBeHidden()

    await page.locator('td.name').first().click()
    for (let i = 1; i < 20; i++) await page.keyboard.press('Shift+ArrowDown')
    await expect(page.locator('td.name.selected')).toHaveCount(20)
    await page.keyboard.press(' ')

    await expect(viewer.root).toBeVisible()
    await expect(viewer.root.getByText(/too many/)).toBeHidden()
  })

  for (const pageName of ['overview', 'products'] as const) {
    test(`space on a cell of the ${pageName} table opens the viewer and keeps the folder selected in the hierarchy`, async ({
      page,
      api,
      projectName,
    }) => {
      const shot = await api.createFolder(projectName, { name: 'sh010', folderType: 'Shot' })
      const task = await api.createTask(projectName, {
        folderId: shot.id,
        name: 'compositing',
        taskType: 'Compositing',
      })
      const product = await api.createProduct(projectName, {
        folderId: shot.id,
        name: 'renderMain',
      })
      const v1 = await api.createVersion(projectName, {
        productId: product.id,
        version: 1,
        taskId: task.id,
      })
      await api.uploadReviewable(projectName, v1.id, MEDIA.stillImage.path)
      if (pageName === 'products') {
        await api.setWorkingViewSettings('versions', projectName, { showGrid: false })
      }
      const overview = new OverviewPage(page)
      const products = new ProductsPage(page)
      const cell = (column: string) =>
        pageName === 'overview'
          ? overview.cell('compositing', column)
          : products.cell('renderMain - v001', column)
      await (pageName === 'overview' ? overview : products).goto(projectName)
      const slicer = new HierarchySlicer(page)
      const viewer = new ViewerPage(page)
      await slicer.select('sh010')

      for (const column of ['name', 'status']) {
        // the left edge: the chevron of the status cell opens its dropdown
        await cell(column).click({ position: { x: 4, y: 4 } })
        await page.keyboard.press(' ')
        await viewer.expectOpen()
        await viewer.close()
        await expect(slicer.cell('sh010')).toHaveClass(/selected/)
      }
    })
  }
})
