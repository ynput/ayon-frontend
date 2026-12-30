import type { BundleMode } from '@shared/util/getBundleMode'

/**
 * Marks the menu items whose actions come from the staging or a developer bundle: their icon takes
 * the colour of the actions dropdown's button. Nothing in production.
 */
export const getBundleModeProps = (bundleMode: BundleMode) =>
  bundleMode === 'production'
    ? {}
    : { className: `bundle-${bundleMode}`, 'data-bundle-mode': bundleMode }
