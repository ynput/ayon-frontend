// The module federation runtime, which loads addon modules. It and what the app shares with addons
// (src/remote/federationHost.ts) are not needed to show the app, so they download on their own, next
// to the list of addon modules. Everything that loads a remote goes through here.
import type {
  loadRemote as LoadRemote,
  registerRemotes as RegisterRemotes,
} from '@module-federation/enhanced/runtime'

export interface RemoteRuntime {
  loadRemote: typeof LoadRemote
  registerRemotes: typeof RegisterRemotes
}

let load: () => Promise<RemoteRuntime> = () => import('@module-federation/enhanced/runtime')
let runtime: Promise<RemoteRuntime> | undefined

/** The app's own runtime, set up with what it shares. Call it before anything loads a remote. */
export const provideRemoteRuntime = (loadRuntime: () => Promise<RemoteRuntime>) => {
  load = loadRuntime
}

/** Starts the download, or returns the one that is running. A failed one is tried again. */
export const getRemoteRuntime = () =>
  (runtime ??= load().catch((error) => {
    runtime = undefined
    throw error
  }))

// Calls run in the order they were made: remotes registered first are there for a later loadRemote
export const loadRemote = async <T>(...args: Parameters<typeof LoadRemote<T>>) =>
  (await getRemoteRuntime()).loadRemote<T>(...args)

export const registerRemotes = async (...args: Parameters<typeof RegisterRemotes>) =>
  (await getRemoteRuntime()).registerRemotes(...args)
