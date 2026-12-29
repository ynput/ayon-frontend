import { expect, test } from '@playwright/test'
import { getScopeEntities } from '../../shared/src/containers/Feed/helpers/feedScopes'

test('versions of one folder give it once, and one without a task gives none', () => {
  const versions = [
    { id: 'v1', product: { id: 'p1' }, folder: { id: 'f1' }, task: { id: 't1' } },
    { id: 'v2', product: { id: 'p2' }, folder: { id: 'f1' }, task: null },
  ]
  expect(getScopeEntities(versions, 'demo')).toEqual({
    product: [
      { id: 'p1', projectName: 'demo' },
      { id: 'p2', projectName: 'demo' },
    ],
    folder: [{ id: 'f1', projectName: 'demo' }],
    task: [{ id: 't1', projectName: 'demo' }],
  })
})
