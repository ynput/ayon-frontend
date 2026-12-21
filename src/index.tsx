import axios, { AxiosError, AxiosResponse } from 'axios'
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
import { loadOverlayScrollbars } from './lazy/loadOverlayScrollbars'

// styles
import 'react-toastify/dist/ReactToastify.css'
import 'primereact/resources/primereact.min.css'
import 'primeicons/primeicons.css'
import '@ynput/ayon-react-components/dist/style.css'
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

axios.interceptors.response.use(
  (response: AxiosResponse) => {
    return response
  },
  (error: AxiosError) => {
    // Handle cases where response might not exist
    if (
      error.response?.status === 401 &&
      window.location.pathname !== '/' &&
      !window.location.pathname.startsWith('/login')
    ) {
      window.location.href = '/'
    }
    return Promise.reject(error)
  },
)

/**
 * Render Application
 *
 * Rendering the root component of the application inside the element with id 'root'.
 */
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(<AppRoot />)
