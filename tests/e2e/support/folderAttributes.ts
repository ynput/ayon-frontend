import { expect, test } from '@playwright/test'
import { AyonApi } from './api'

/**
 * Four shots whose folder attributes sort in different orders, each with a task and a version.
 * `duration` (number) and `complexity` (enum: easy, medium, hard) are folder-only attributes; sh_c has
 * neither. `frameStart` also exists on tasks and versions: sh_c inherits the project's (1001), and the
 * tasks and versions hold values in another order than their folders.
 */
export const SHOTS = [
  { key: 'a', duration: 30, complexity: 'medium', frameStart: 1300, ownFrameStart: 10 },
  { key: 'b', duration: 10, complexity: 'hard', frameStart: 1100, ownFrameStart: 40 },
  {
    key: 'c',
    duration: undefined,
    complexity: undefined,
    frameStart: undefined,
    ownFrameStart: 20,
  },
  { key: 'd', duration: 20, complexity: 'easy', frameStart: 1200, ownFrameStart: 30 },
] as const

export type SeededShots = Record<string, { folderId: string; taskId: string; versionId: string }>

/** Skips the test on a server without the folder-only attributes the shots use (they are never created) */
const requireFolderAttributes = async (api: AyonApi) => {
  const { attributes } = await api.get('/api/attributes')
  const missing = ['duration', 'complexity'].filter(
    (name) => !attributes.some((a: any) => a.name === name && a.scope?.includes('folder')),
  )
  test.skip(missing.length > 0, `the server has no folder attribute ${missing.join(', ')}`)
}

export const seedShots = async (api: AyonApi, projectName: string): Promise<SeededShots> => {
  await requireFolderAttributes(api)
  const seeded: SeededShots = {}
  for (const shot of SHOTS) {
    const attrib: Record<string, unknown> = {}
    if (shot.duration !== undefined) attrib.duration = shot.duration
    if (shot.complexity !== undefined) attrib.complexity = shot.complexity
    if (shot.frameStart !== undefined) attrib.frameStart = shot.frameStart
    const folder = await api.createFolder(projectName, {
      name: `sh_${shot.key}`,
      folderType: 'Shot',
      attrib,
    })
    const own = { attrib: { frameStart: shot.ownFrameStart } }
    const task = await api.createTask(projectName, {
      folderId: folder.id,
      name: `t_${shot.key}`,
      ...own,
    })
    const product = await api.createProduct(projectName, {
      folderId: folder.id,
      name: `p_${shot.key}`,
    })
    const version = await api.createVersion(projectName, { productId: product.id, ...own })
    seeded[shot.key] = { folderId: folder.id, taskId: task.id, versionId: version.id }
  }
  // FLAG (server, not the app): the dev server gives a new folder a duration of 0, clear it
  await expect
    .poll(async () => {
      await api.updateFolder(projectName, seeded.c.folderId, { attrib: { duration: null } })
      return (await api.getFolder(projectName, seeded.c.folderId)).attrib.duration ?? null
    })
    .toBeNull()
  return seeded
}

/** Row name patterns for an order of shot keys, e.g. 'bdac': t_b, p_b - v001, ... */
export const shotRows = (order: string) =>
  order.split('').map((key) => new RegExp(`[tp]_${key}(\\b|$)`))
