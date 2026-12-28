import { useEffect, useState } from 'react'
import { PubSub } from '@shared/util'

const DONE_STATUSES = ['finished', 'failed']

type EventMessage = {
  id: string
  status: string
  description: string
}

// Tracks uploaded addon installs while the upload dialog is mounted. The addon list refreshes
// itself once the new version is loaded on every replica (listAddons in getAddons.ts).
export const useAddonInstallEvents = () => {
  const [installIds, setInstallIds] = useState<string[]>([])
  const [installEvents, setInstallEvents] = useState<Record<string, EventMessage>>({})

  useEffect(() => {
    const onInstall = (_topic: string, message: EventMessage) => {
      if (!message?.id) return
      setInstallEvents((events) => ({ ...events, [message.id]: message }))
    }
    const token = PubSub.subscribe('addon.install', onInstall)
    return () => PubSub.unsubscribe(token)
  }, [])

  const tracked = installIds.map((id) => installEvents[id])
  const isInstalling = tracked.some((event) => !DONE_STATUSES.includes(event?.status))
  const installError = tracked
    .filter((event) => event?.status === 'failed')
    .map((event) => event.description)
    .join(', ')

  return { setInstallIds, isInstalling, installError }
}
