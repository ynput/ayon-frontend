import { usePowerpack } from '@shared/context'
import { useLoadModule } from '@shared/hooks'
import { PlayerPlugins } from '@ynput/ayon-player/plugins'

// open would remount it, which reloads the video and autoplays it again (undoing a pause).
export const useViewerPowerPackPlugins = ({
  skip: skipAll = false,
}: { skip?: boolean } | undefined = {}): {
  plugins: PlayerPlugins | undefined
  isLoaded: boolean
  isLoading: boolean
} => {
  const { powerLicense, isLoading: isLoadingLicense } = usePowerpack()
  const minVersion = '1.0.0'

  // skip loading if powerpack license is not available
  const skip = skipAll || (!isLoadingLicense && !powerLicense)

  const [Annotations, { isLoaded, isLoading }] = useLoadModule({
    addon: 'powerpack',
    remote: 'annotations',
    module: 'PlayerPlugin',
    fallback: undefined,
    minVersion,
    defer: isLoadingLicense, // wait for the license check (reported as loading)
    skip,
  })

  return { plugins: { Annotations }, isLoaded, isLoading }
}

export type ViewerPowerPackPlugins = ReturnType<typeof useViewerPowerPackPlugins>
