import { useRemoteModules } from '@shared/context'
import { loadRemote } from '@shared/util/remoteRuntime'
import { useEffect, useRef, useState } from 'react'
import { isVersionAtLeast } from '@shared/util/versions'

interface Props<T> {
  addon: string
  remote: string
  module: string
  fallback: T
  debug?: boolean
  minVersion?: string // minimum version required for this module
  // Some older remotes expose modules under names different from the ones they list.
  requireListed?: boolean
  skip?: boolean // skip loading if module is provided externally
  defer?: boolean // don't load yet (reported as loading), e.g. until the module is needed
}

export const useLoadModule = <T>({
  addon,
  remote,
  module,
  fallback,
  minVersion,
  requireListed = false,
  skip = false,
  defer = false,
}: Props<T>): [
  T,
  { isLoaded: boolean; isLoading: boolean; outdated?: { current: string; required: string } },
] => {
  const { remotesInitialized, modules } = useRemoteModules()
  const [isLoading, setIsLoading] = useState(true)
  const [isLoaded, setIsLoaded] = useState<string | boolean>(false)
  const [isOutdated, setIsOutdated] = useState(false)
  const loadedRemote = useRef<T>(fallback)

  useEffect(() => {
    // skip loading if module is provided externally
    if (skip) {
      setIsLoading(false)
      setIsLoaded(true)
      return
    }

    // wait for remotes to be initialized
    if (defer || !remotesInitialized || !addon || !remote || !module) return

    // check if remote and module exist
    const initializedRemote = modules.find((m) => m.addonName === addon)

    if (!initializedRemote) {
      console.log('remote not found', { addon, remote, module })
      setIsLoading(false)
      return
    }

    // check remote meets minimum version requirement. Without build metadata: an addon dev server
    // (?addonDev=) reports its version as "<version>+dev".
    const remoteVersion = initializedRemote.addonVersion.split('+')[0]
    if (
      minVersion &&
      !isVersionAtLeast(remoteVersion, minVersion) &&
      minVersion + '-dev' !== remoteVersion
    ) {
      console.log('remote version does not meet minimum requirement', {
        addon,
        remote,
        module,
        current: initializedRemote.addonVersion,
        required: minVersion,
      })

      setIsOutdated(true)
      setIsLoading(false)

      // use fallback if version requirement not met
      return
    }

    setIsOutdated(false)
    const initializedModule = initializedRemote.modules[remote]

    if (!initializedModule || (requireListed && !initializedModule.includes(module))) {
      setIsLoading(false)
      return console.log('module not found', { addon, remote, module })
    }

    // check if module is already loaded
    if (isLoaded === module) {
      setIsLoading(false)
      return
    }
    // a skip → load switch (e.g. license resolved) left this false
    setIsLoading(true)
    loadRemote<{ default: T }>(`${remote}/${module}`, {
      from: 'runtime',
    })
      .then((remote) => {
        setIsLoaded(module)
        setIsLoading(false)
        if (remote) loadedRemote.current = remote['default']
      })
      .catch((e) => {
        setIsLoading(false)
        console.error('error loading remote', remote, module, e)
      })
  }, [
    isLoaded,
    remotesInitialized,
    modules,
    addon,
    remote,
    module,
    minVersion,
    requireListed,
    skip,
    defer,
  ])

  return [
    loadedRemote.current,
    {
      isLoaded: isLoaded === module,
      isLoading,
      outdated: isOutdated
        ? {
            current: modules.find((m) => m.addonName === addon)?.addonVersion || 'unknown',
            required: minVersion?.replace('-dev', '') || 'unknown',
          }
        : undefined,
    },
  ]
}
