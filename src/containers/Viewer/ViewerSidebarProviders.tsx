import { useEffect } from 'react'
import { usePlayerPlayback } from '@ynput/ayon-player'
import type { SidebarProvidersProps } from '@ynput/ayon-player/plugins'
import { DetailsPanelProvider, useDetailsPanelContext } from '@shared/context'
import { writeLocalStorage } from '@shared/hooks'

export const VIEWER_AUDIO_KEY = 'AY_V_AU'

// Its own component, so playback updates don't re-render the details panel's provider.
const SaveAudio = () => {
  const { audio } = usePlayerPlayback()
  useEffect(() => writeLocalStorage(VIEWER_AUDIO_KEY, audio), [audio])
  return null
}

// The player gives the details panel its own handlers (go to frame, frame links, image preview),
// so the viewer's panel gets its own provider inside the player. It keeps what the page's
// provider gets from the app and the player doesn't know about.
const ViewerSidebarProviders = ({ children, detailsPanel }: SidebarProvidersProps) => {
  const page = useDetailsPanelContext()

  return (
    <DetailsPanelProvider
      {...detailsPanel}
      // the player's is the Review licence; the provider checks Power Pack's itself
      hasLicense={undefined}
      viewer={page.viewer}
      onOpenViewer={page.onOpenViewer}
      SubtasksManager={page.SubtasksManager}
    >
      <SaveAudio />
      {children}
    </DetailsPanelProvider>
  )
}

export default ViewerSidebarProviders
