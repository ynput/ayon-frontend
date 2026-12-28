// The packages an addon shares with AYON, and those the dev server resolves to the addon's own
// copy. No imports: the unit tests load it as is.

export const COMPONENT_LIBRARY = '@ynput/ayon-react-components'
// packages AYON provides to addons (vite federation config and src/remote/hostSharedModules.ts)
export const HOST_PACKAGES = [
  'react',
  'react-dom',
  'styled-components',
  COMPONENT_LIBRARY,
  '@reduxjs/toolkit',
  'react-redux',
  'react-router',
  'react-router-dom',
  'react-toastify',
]
/**
 * The ones an addon's build still has its own copy of: AYON doesn't provide styled-components, and
 * that copy runs before AYON's React is handed over. For the rest the build has none, because it
 * would never be used, and the federation plugin puts some copies (the component library with
 * everything it imports) in a file every page downloads.
 */
export const FALLBACK_PACKAGES = ['react', 'styled-components']
export const SHARED_PACKAGE = '@ynput/ayon-frontend-shared'
export const ADDON_API = '@ynput/ayon-addon'

/**
 * Always resolved from the addon's root, whoever imports them: a linked SDK must use the addon's
 * React, router and store, never the checkout's; and a contract package's previews (imported by
 * the dev shell from wherever the package really is, often another repo with its own
 * node_modules) must render with the addon's React and SDK. A second SDK would have its own
 * registry, and the scenes' SlotOutlet would see none of the addon's contributions.
 */
export const DEDUPE = [...HOST_PACKAGES, SHARED_PACKAGE, ADDON_API]
