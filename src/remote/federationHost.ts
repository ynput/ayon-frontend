// Module federation for the app, in its own chunk (see shared/src/util/remoteRuntime.ts): the
// runtime, set up with the modules addons get from the app.
import { init, loadRemote, registerRemotes } from '@module-federation/enhanced/runtime'
import { shareHostModules } from './hostSharedModules'

init({ name: 'host', remotes: [] })
// addons get the host's modules (one React, store, api cache and set of contexts)
shareHostModules()

export { loadRemote, registerRemotes }
