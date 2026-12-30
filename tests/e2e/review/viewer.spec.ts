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
    await viewer.expectVideo(fileId, MEDIA.navyVideo)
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
      await viewer.root.locator('.video-wrapper').click({ button: 'right' })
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
    await viewer.expectVideo(secondFile.fileId, MEDIA.navyVideo)
    await viewer.root.locator('.video-wrapper').click({ button: 'right' })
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
    await viewer.expectVideo(v1.reviewables[0].fileId, MEDIA.navyVideo)
    await expect(viewer.totalFrames).toHaveValue(String(MEDIA.navyVideo.frames))

    await expect(viewer.control('pause')).toBeVisible()
    await viewer.pause()

    await viewer.control('skip_previous').click()
    await viewer.expectFrame(1)

    await viewer.control('play_arrow').click()
    await expect(viewer.control('pause')).toBeVisible()
    await expect.poll(async () => (await viewer.videoState()).currentTime).toBeGreaterThan(0.5)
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
    await viewer.expectImage(MEDIA.stillImage.fileName, MEDIA.stillImage)
    await expect(viewer.video).toHaveCount(0)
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
    await viewer.expectVideo(v1.reviewables[0].fileId, MEDIA.navyVideo)

    await viewer.nextVersionButton.click()

    await viewer.expectVersion('v002')
    await viewer.expectVideo(v2.reviewables[0].fileId, MEDIA.greenVideo)
    await expect(viewer.nextVersionButton).toBeDisabled()

    await page.keyboard.press('a')

    await viewer.expectVersion('v001')
    await viewer.expectVideo(v1.reviewables[0].fileId, MEDIA.navyVideo)

    await viewer.selectVersion('v002')

    await viewer.expectVideo(v2.reviewables[0].fileId, MEDIA.greenVideo)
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
    await viewer.expectImage('still', MEDIA.stillImage)
    await expect(viewer.video).toHaveCount(0)

    await viewer.reviewableCard(video.fileId).click()

    await expect(viewer.reviewableCard(video.fileId)).toHaveClass(/selected/)
    await viewer.expectVideo(video.fileId, MEDIA.navyVideo)
    await expect(viewer.image('still')).toHaveCount(0)

    await page.keyboard.press('s')

    await expect(viewer.reviewableCard(still.fileId)).toHaveClass(/selected/)
    await viewer.expectImage('still', MEDIA.stillImage)
  })

  test('play, pause and step frames with the keyboard', async ({ page, api, projectName }) => {
    const {
      versions: [v1],
    } = await seedReviewVersions(api, projectName, [[{ media: MEDIA.navyVideo }]])
    const products = new ProductsPage(page)
    await products.goto(projectName)
    await products.openInViewer('renderMain - v001')
    const viewer = new ViewerPage(page)
    await viewer.expectVideo(v1.reviewables[0].fileId, MEDIA.navyVideo)
    await expect(viewer.control('pause')).toBeVisible()
    // see ViewerPage.pause: let it play a few frames before pausing
    await expect.poll(async () => (await viewer.videoState()).currentTime).toBeGreaterThan(0.2)

    await page.keyboard.press('k')
    await expect(viewer.control('play_arrow')).toBeVisible()
    await expect.poll(async () => (await viewer.videoState()).paused).toBe(true)
    await viewer.goToFrame(100)

    await page.keyboard.press('ArrowRight')
    await viewer.expectFrame(101)
    await page.keyboard.press('ArrowLeft')
    await viewer.expectFrame(100)
    await page.keyboard.press('ArrowLeft')
    await viewer.expectFrame(99)
    await page.keyboard.press('l')
    await viewer.expectFrame(104)

    await viewer.goToFrameAndPress(120, 'ArrowRight')
    await viewer.expectFrame(121)
    await viewer.goToFrameAndPress(100, 'l')
    await viewer.expectFrame(105)
    await viewer.goToFrameAndPress(120, 'D', true)
    await viewer.expectFrame(MEDIA.navyVideo.frames!)
    await viewer.goToFrameAndPress(120, 'A', true)
    await viewer.expectFrame(1)

    await page.keyboard.press('k')
    await expect(viewer.control('pause')).toBeVisible()
    await expect.poll(async () => (await viewer.videoState()).paused).toBe(false)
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
    await viewer.expectVideo(fileIds[0], MEDIA.navyVideo)
    await expect(viewer.control('pause')).toBeVisible()

    await page.keyboard.press('ArrowDown')

    await viewer.expectVideo(fileIds[1], MEDIA.navyVideo)

    await page.keyboard.press(' ')

    await expect(viewer.control('pause')).toBeVisible()
    await expect.poll(async () => (await viewer.videoState()).currentTime).toBeGreaterThan(0.5)

    await page.keyboard.press(' ')

    await expect(viewer.control('play_arrow')).toBeVisible()
    await expect.poll(async () => (await viewer.videoState()).paused).toBe(true)
    expect((await viewer.videoState()).currentTime).toBeGreaterThan(0.5)
    await viewer.expectVideo(fileIds[1], MEDIA.navyVideo)
  })

  // FLAG (app bug): Shift+A / Shift+D (go to start / end) also switch version; useReviewShortcuts ignores Shift
  // fixed in ynput/ayon-frontend#2406, switch back to test() once it is merged
  test.fixme(
    'go to start and end with Shift+A / Shift+D keeps the version',
    async ({ page, api, projectName }) => {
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
      await viewer.expectVideo(v1.reviewables[0].fileId, MEDIA.navyVideo)
      await viewer.pause()
      await viewer.goToFrame(120)

      await page.keyboard.press('Shift+D')

      await viewer.expectFrame(MEDIA.navyVideo.frames!)
      await viewer.expectVersion('v001')

      await page.keyboard.press('Shift+A')

      await viewer.expectFrame(1)
      await viewer.expectVersion('v001')
    },
  )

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
