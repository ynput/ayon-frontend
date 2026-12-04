import { useMemo } from 'react'
import { useContributions } from '@ynput/ayon-addon'
import { contributionEngine, type ViewerContribution, type ViewerEngine } from '@ynput/ayon-player'

/**
 * The viewers addons contribute for other file formats (`player.viewer`: PDF, audio, text, ...),
 * as the player's engines. `isLoading` is true while AYON still loads addon manifests: the viewer
 * waits for them, so the player doesn't build its clips twice.
 */
const useViewerEngines = (): { engines: ViewerEngine[]; isLoading: boolean } => {
  const { contributions, isLoading } = useContributions('player.viewer')
  const engines = useMemo(
    () => (contributions as unknown as ViewerContribution[]).map(contributionEngine),
    [contributions],
  )
  return { engines, isLoading }
}

export default useViewerEngines
