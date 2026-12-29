import { FC, useEffect, useState } from 'react'
import { useRemoteModules } from '@shared/context'
import { useLoadModule } from '@shared/hooks'
import { afterStartup } from '@shared/util'
import {
  Location,
  NavigateFunction,
  SetURLSearchParams,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom'

interface AppRemoteLoaderProps {}

type ModuleAppProps = {
  addon: {
    addonName: string
    addonVersion: string
  }
  remote: string
  module: string
}

type RemoteAppProps = {
  name: string
  version: string
  location: Location<any>
  searchParams: URLSearchParams
  setSearchParams: SetURLSearchParams
  navigate: NavigateFunction
}

const ModuleApp = ({ addon, remote, module }: ModuleAppProps) => {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [RemoteApp, { isLoaded }] = useLoadModule<FC<RemoteAppProps>>({
    addon: addon.addonName,
    remote,
    module,
    fallback: () => null,
  })

  if (!isLoaded) return null

  const id = `${addon.addonName}-${remote}-${module}`

  return (
    <RemoteApp
      key={id}
      name={addon.addonName}
      version={addon.addonVersion}
      location={location}
      searchParams={searchParams}
      setSearchParams={setSearchParams}
      navigate={navigate}
    />
  )
}

const AppRemoteLoader: FC<AppRemoteLoaderProps> = () => {
  const { modules } = useRemoteModules()

  // they show nothing until they are asked to (e.g. a dialog), so they don't compete with the page
  // and the addons' manifests. But they load right after it: until then a click on what opens the
  // dialog does nothing. Once loaded they stay, also when the page changes.
  const [isStarted, setIsStarted] = useState(false)
  useEffect(() => afterStartup(() => setIsStarted(true), 0), [])
  if (!isStarted) return null

  return modules.map((addon) =>
    Object.entries(addon.modules).map(([remote, modulesList]) =>
      modulesList
        .filter((m) => m.includes('App'))
        .map((module, i) => (
          <ModuleApp
            key={module + remote + i.toString()}
            module={module}
            remote={remote}
            addon={addon}
          />
        )),
    ),
  )
}

export default AppRemoteLoader
