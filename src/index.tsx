import ReactDOM from 'react-dom/client'
import { init } from '@module-federation/enhanced/runtime'
import { shareHostModules } from './remote/hostSharedModules'
import { provideAddonHost } from './remote/addonHost'

// Initialize Module Federation runtime
// Use dynamic origin based on current window.location for production deployments
init({
  name: 'host',
  remotes: [],
})
// addons get the host's @shared modules (one store, api cache and set of contexts)
shareHostModules()
// what @ynput/ayon-addon gets from the app (user, layout components)
provideAddonHost()
// keep this entry free of components so hot updates never re-run it (see AppRoot.tsx)
import AppRoot from './AppRoot'
import { afterStartup } from '@shared/util'
import { setAxiosUnauthorizedHandler } from '@shared/util/axiosSession'
import { loadOverlayScrollbars } from './lazy/loadOverlayScrollbars'

// styles
import 'react-toastify/dist/ReactToastify.css'
// the rules of the primereact components the app and addons use (vite-plugins/splitPrimeReactCss.ts)
import 'virtual:primereact-core.css'
// ARC's styles, with the theme of the primereact components in use (the rest: below)
import 'virtual:arc-core.css'
import './styles/loadingShimmer.scss'
import './styles/index.scss'
import 'react-perfect-scrollbar/dist/css/styles.css'

import { v4 as uuid } from 'uuid'

// generate unique session id
declare global {
  interface Window {
    senderId: string
  }
}

window.senderId = uuid()

// ARC's dropdown lists use it (src/lazy/LazyOverlayScrollbars.tsx): ready before one opens
afterStartup(() => void loadOverlayScrollbars())
// the app draws no primeicons (primereact 9.6 uses svg icons), but addons may use `pi pi-*` classes:
// load the icon font's css after start up instead of blocking the first paint
afterStartup(() => void import('primeicons/primeicons.css'))
// the other primereact components' css, for addons that use them
afterStartup(() => void import('virtual:primereact-rest.css'))
afterStartup(() => void import('virtual:arc-rest.css'))

// an axios request that answers 401: the session is gone, back to the login page
setAxiosUnauthorizedHandler(() => {
  if (window.location.pathname !== '/' && !window.location.pathname.startsWith('/login')) {
    window.location.href = '/'
  }
})

/**
 * Render Application
 *
 * Rendering the root component of the application inside the element with id 'root'.
 */
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(<AppRoot />)
