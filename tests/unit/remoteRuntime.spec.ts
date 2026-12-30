import { expect, test } from '@playwright/test'
import {
  loadRemote,
  provideRemoteRuntime,
  registerRemotes,
} from '../../shared/src/util/remoteRuntime'

test('addons still load when the download of their runtime fails the first time', async () => {
  const calls: string[] = []
  let tries = 0
  provideRemoteRuntime(async () => {
    if (++tries === 1) throw new Error('offline')
    return {
      registerRemotes: ([remote]: { name: string }[]) => void calls.push(`register ${remote.name}`),
      loadRemote: async (id: string) => void calls.push(`load ${id}`),
    } as any
  })

  registerRemotes([{ name: 'planner', entry: '/remoteEntry.js' }])
  await expect(loadRemote('planner/Page')).rejects.toThrow('offline')
  await loadRemote('planner/Page')
  registerRemotes([{ name: 'reports', entry: '/remoteEntry.js' }])
  await loadRemote('reports/Page')

  expect(tries).toBe(2)
  expect(calls).toEqual([
    'register planner',
    'load planner/Page',
    'register reports',
    'load reports/Page',
  ])
})
