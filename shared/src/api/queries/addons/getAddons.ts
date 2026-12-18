import { useMemo } from 'react'
// the modules themselves, not their indexes, so the unit test can load the query
import { api as addonsApi } from '@shared/api/generated/addons'
import type { ListAddonsApiResponse } from '@shared/api/generated/addons'
import PubSub from '@shared/util/pubsub'

// Server events that change which addons are loaded, finished once every replica is done
// (addon.hot_load after an install, addon.hot_unload after a delete). Exported for tests.
export const ADDON_CHANGE_TOPICS = ['addon.hot_load', 'addon.hot_unload']
// after a reconnect: an addon change may have been missed
const RECONNECT_TOPIC = 'client.connected'
const DONE_STATUSES = ['finished', 'failed']
// several addons installed at once refetch the list once
const REFRESH_DELAY = 500

// true when the message means the loaded addons may have changed
export const isAddonChangeDone = (topic: string, message?: { status?: string }) =>
  topic === RECONNECT_TOPIC || DONE_STATUSES.includes(message?.status ?? '')

const enhancedApi = addonsApi.enhanceEndpoints({
  endpoints: {
    listAddons: {
      providesTags: ['addonList'],
      // Installing or deleting an addon no longer restarts the server (and with it reloads the
      // page), so the cached list is refreshed when the server finishes loading or unloading
      // one. RemoteModulesProvider keeps the list for the whole session, so this works on every page,
      // also for installs from another tab or by another admin.
      async onCacheEntryAdded(_arg, { dispatch, cacheEntryRemoved }) {
        let timer: ReturnType<typeof setTimeout> | undefined
        const refresh = (topic: string, message?: { status?: string }) => {
          if (!isAddonChangeDone(topic, message)) return
          clearTimeout(timer)
          timer = setTimeout(() => {
            dispatch(
              enhancedApi.util.invalidateTags([
                'addonList',
                'bundleList',
                'addonSettingsList',
                // the market's installed and update states
                'marketAddon',
              ]),
            )
          }, REFRESH_DELAY)
        }
        const tokens = [...ADDON_CHANGE_TOPICS, RECONNECT_TOPIC].map((topic) =>
          PubSub.subscribe(topic, refresh),
        )
        await cacheEntryRemoved
        clearTimeout(timer)
        tokens.forEach((token) => PubSub.unsubscribe(token))
      },
    },
  },
})

export const { useListAddonsQuery } = enhancedApi

type AddonScope = 'project' | 'settings' | 'dashboard'

export type ScopedAddon = {
  name: string
  title: string
  version: string
  settings: any
}

// version of an addon in the bundle to show, undefined when the bundle doesn't have it
export type ScopedAddonVersion = (addonName: string) => string | undefined

type ScopedAddonsArg = {
  // defaults to the production version
  getVersion?: ScopedAddonVersion
}

// addons with a frontend for the scope, in the version of the given bundle
const getScopedAddons = (
  response: ListAddonsApiResponse,
  scope: AddonScope,
  getVersion?: ScopedAddonVersion,
): ScopedAddon[] => {
  const result: ScopedAddon[] = []
  for (const definition of response.addons) {
    const version = getVersion ? getVersion(definition.name) : definition.productionVersion
    const versDef = version ? definition.versions[version] : undefined
    if (!version || !versDef) continue
    const scopeSettings = (versDef.frontendScopes as Record<string, any> | undefined)?.[scope]
    if (!scopeSettings) continue

    result.push({
      name: definition.name,
      title: definition.title,
      version,
      settings: scopeSettings,
    })
  }
  return result
}

// The scoped lists are derived from listAddons({}) instead of being separate queries:
// it's the same GET /api/addons, so pages no longer request it two or three times on load,
// and the lists refresh when addons change ('addonList' tag).
const useScopedAddonsQuery =
  (scope: AddonScope) =>
  ({ getVersion }: ScopedAddonsArg = {}, options?: { skip?: boolean }) => {
    const result = useListAddonsQuery({}, options)
    const data = useMemo(
      () => (result.data ? getScopedAddons(result.data, scope, getVersion) : undefined),
      [result.data, getVersion],
    )
    return { ...result, data }
  }

// Return a list of addons which have project-scoped frontend
export const useGetProjectAddonsQuery = useScopedAddonsQuery('project')
// Return a list of addons with settings-scoped frontend
export const useGetSettingsAddonsQuery = useScopedAddonsQuery('settings')
// Return a list of addons with dashboard-scoped frontend
export const useGetDashboardAddonsQuery = useScopedAddonsQuery('dashboard')

export default enhancedApi
