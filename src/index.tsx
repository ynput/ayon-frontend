import ReactDOM from 'react-dom/client'
import { provideAddonHost } from './remote/addonHost'

// module federation loads next to the app, with what addons get from it (one store, api cache and
// set of contexts)
provideRemoteRuntime(() => import('./remote/federationHost'))
// what @ynput/ayon-addon gets from the app (user, layout components)
provideAddonHost()
// keep this entry free of components so hot updates never re-run it (see AppRoot.tsx)
import AppRoot from './AppRoot'
import { afterStartup } from '@shared/util'
import { provideRemoteRuntime } from '@shared/util/remoteRuntime'
import { setAxiosUnauthorizedHandler } from '@shared/util/axiosSession'
import { loadIconFont } from './lazy/loadIconFont'
import { loadOverlayScrollbars } from './lazy/loadOverlayScrollbars'

// styles
import 'react-toastify/dist/ReactToastify.css'
// the rules of the primereact components the app and addons use (vite-plugins/splitPrimeReactCss.ts)
import 'virtual:primereact-core.css'
// ARC's styles, with the theme of the primereact components in use (the rest: below)
import 'virtual:arc-core.css'
import '@shared/styles/loadingShimmer.scss'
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

// the icons that are not in the small font the page starts with
afterStartup(() => void loadIconFont().catch(console.error), 0)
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
