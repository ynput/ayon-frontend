import { test, expect } from '@playwright/test'
import { getEntitiesViewerIds } from '../../shared/src/containers/ProjectTreeTable/utils/getEntityViewerIds'

const entity = (entityType: string, entityId: string, rest = {}) =>
  ({ entityType, entityId, ...rest } as any)

test('several folders or tasks are all passed on, in order', () => {
  expect(getEntitiesViewerIds([entity('folder', 'f1'), entity('task', 't1')])).toEqual({
    folderId: 'f1',
    timelineTargets: [{ folderId: 'f1' }, { taskId: 't1' }],
  })
})

test('a single folder opens as itself', () => {
  expect(getEntitiesViewerIds([entity('folder', 'f1')])).toEqual({ folderId: 'f1' })
})

test('several versions need no lookup', () => {
  const versions = [entity('version', 'v1'), entity('version', 'v2')]
  expect(getEntitiesViewerIds(versions)).toEqual({ versionId: 'v1', versionIds: ['v1', 'v2'] })
})
