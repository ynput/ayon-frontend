import { expect, test } from '@playwright/test'
// first: the api's client reads the page's address, PubSub the global window, when they load
import './support/windowGlobal'
import { createStandaloneStore } from '../../shared/src/api/base/store'
import getAddonsApi from '../../shared/src/api/queries/addons/getAddons'
import PubSub from '../../shared/src/util/pubsub'

// The addon list refreshes itself when the server finishes loading or unloading an addon
// (addon.hot_load / addon.hot_unload), so a page opened after an install (bundles after the
// market) shows the new addon without reloading the browser.

const { listAddons } = getAddonsApi.endpoints

// answers GET /api/addons with the addon names given, counting the requests
const serveAddons = () => {
  const served = { names: ['core'], requests: 0 }
  globalThis.fetch = (async () => {
    served.requests += 1
    const addons = served.names.map((name) => ({ name, title: name, versions: {} }))
    return new Response(JSON.stringify({ addons }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch
  return served
}

const names = (store: ReturnType<typeof createStandaloneStore>) =>
  listAddons
    .select({})(store.getState())
    .data?.addons.map((addon) => addon.name)

// the list waits half a second so that several installs refetch it once
const settle = () => new Promise((resolve) => setTimeout(resolve, 700))

test('the addon list refetches once the server finishes loading a new addon', async () => {
  const served = serveAddons()
  const store = createStandaloneStore()
  const subscription = store.dispatch(listAddons.initiate({}))
  await subscription
  expect(names(store)).toEqual(['core'])

  served.names = ['core', 'new_addon']
  // dispatched when the install starts: not loaded yet, nothing to refetch
  PubSub.publishSync('addon.hot_load', { id: '1', status: 'pending' })
  await settle()
  expect(served.requests).toBe(1)

  PubSub.publishSync('addon.hot_load', { id: '1', status: 'finished' })
  PubSub.publishSync('addon.hot_load', { id: '2', status: 'failed' })
  await settle()
  expect(names(store)).toEqual(['core', 'new_addon'])
  expect(served.requests).toBe(2)

  served.names = ['core']
  PubSub.publishSync('addon.hot_unload', { id: '3', status: 'finished' })
  await settle()
  expect(names(store)).toEqual(['core'])

  // the list is not used any more: no requests
  subscription.unsubscribe()
  await new Promise((resolve) => setTimeout(resolve, 100))
  const requests = served.requests
  PubSub.publishSync('addon.hot_load', { id: '4', status: 'finished' })
  await settle()
  expect(served.requests).toBe(requests)
})

test('the addon list refetches after a reconnect, which may have missed an install', async () => {
  const served = serveAddons()
  const store = createStandaloneStore()
  const subscription = store.dispatch(listAddons.initiate({}))
  await subscription

  served.names = ['core', 'new_addon']
  PubSub.publishSync('client.connected', { topic: 'client.connected' })
  await settle()
  expect(names(store)).toEqual(['core', 'new_addon'])
  subscription.unsubscribe()
})
