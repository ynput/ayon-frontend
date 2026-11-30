import { useEffect, useState } from 'react'
import api from '@shared/api'
import { PubSub } from '@shared/util'
import { useAppDispatch } from '@state/store'

const DONE_STATUSES = ['finished', 'failed']

type EventMessage = {
  id: string
  status: string
  description: string
}

// Tracks uploaded addon installs and refreshes the addon list once a new version is loaded on
// every replica (addon.hot_load finished). Subscribed only while the upload dialog is mounted.
export const useAddonInstallEvents = () => {
  const dispatch = useAppDispatch()
  const [installIds, setInstallIds] = useState<string[]>([])
  const [installEvents, setInstallEvents] = useState<Record<string, EventMessage>>({})

  useEffect(() => {
    const onInstall = (_topic: string, message: EventMessage) => {
      if (!message?.id) return
      setInstallEvents((events) => ({ ...events, [message.id]: message }))
    }
    const onHotLoad = (_topic: string, message: EventMessage) => {
      if (!DONE_STATUSES.includes(message?.status)) return
      dispatch(api.util.invalidateTags(['addonList', 'bundleList']))
    }

    const tokens = [
      PubSub.subscribe('addon.install', onInstall),
      PubSub.subscribe('addon.hot_load', onHotLoad),
    ]
    return () => tokens.forEach((token) => PubSub.unsubscribe(token))
  }, [dispatch])

  const tracked = installIds.map((id) => installEvents[id])
  const isInstalling = tracked.some((event) => !DONE_STATUSES.includes(event?.status))
  const installError = tracked
    .filter((event) => event?.status === 'failed')
    .map((event) => event.description)
    .join(', ')

  return { setInstallIds, isInstalling, installError }
}
