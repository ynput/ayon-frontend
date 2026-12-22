import { useGetBundleAddon } from './useGetBundleAddon'

/** The first Review version that adds its player plugins (comparison, timeline) to the viewer. */
export const REVIEW_VIEWER_MIN_VERSION = '1.0.19'

/** Whether the viewer can compare two versions: the comparison comes from the Review addon. */
export const useCanCompareInViewer = () => {
  const { getBundleAddonVersion } = useGetBundleAddon()
  return !!getBundleAddonVersion('review', { minVersion: REVIEW_VIEWER_MIN_VERSION })
}
