import { useDispatch } from 'react-redux'
import { api } from '@shared/api'
import {
  downloadActionFile,
  openActionUrl,
  type ActionUrlHost,
} from '../util/openActionUrl'
import { useLauncherLink } from './useLauncherLink'

export type ActionTriggersProps = {
  searchParams: URLSearchParams
  onSetSearchParams: (params: URLSearchParams) => void
  onNavigate: (uri: string) => void
  /** only for a page that is not AYON's own */
  urlHost?: ActionUrlHost
}

interface QueryParams {
  [key: string]: string
}

interface ActionPayload {
  query?: QueryParams // adds query params to the URL
  uri?: string // navigates to a different page
  new_tab?: boolean // opens a new tab
  extra_download?: string // triggers a file download from a URL
  extra_clipboard?: string // copies string content to clipboard
  extra_reload?: string[] // list of tags to invalidate
  [key: string]: any
}

export const useActionTriggers = ({
  searchParams,
  onSetSearchParams,
  onNavigate,
  urlHost,
}: ActionTriggersProps) => {
  const dispatch = useDispatch()
  const openLauncher = useLauncherLink({ onNavigate })
  const handleActionPayload = (actionType: string, payload: ActionPayload | null): void => {
    if (!payload) return

    if (actionType === 'launcher') {
      if (payload?.uri) {
        openLauncher(payload.uri)
      }
    } else if (actionType === 'query') {
      // Validate it is an object of key:value pairs with value being string
      const isValid = Object.values(payload.query as QueryParams).every((value) => {
        return typeof value === 'string'
      })

      if (!isValid) {
        throw new Error('Invalid payload: query')
      } else {
        // Add query params to URL
        for (const [key, value] of Object.entries(payload.query as QueryParams)) {
          searchParams.set(key, value)
        }
        onSetSearchParams(searchParams)
      }
    } else if (actionType === 'navigate') {
      // Validate it is a string
      if (typeof payload.uri !== 'string') {
        throw new Error('Invalid payload: navigate')
      } else {
        // Navigate to the specified page
        onNavigate(payload.uri)
      }
    } else if (actionType === 'redirect') {
      // Validate it is a string
      if (typeof payload.uri !== 'string') {
        throw new Error('Invalid payload: redirect')
      } else {
        openActionUrl(payload.uri, payload.new_tab || false, urlHost)
      }
    }

    //
    // Sub-actions
    //

    if ('extra_download' in payload) {
      // Validate it is a string
      if (typeof payload.extra_download !== 'string') {
        throw new Error('Invalid payload: extra_download')
      } else {
        downloadActionFile(payload.extra_download, urlHost)
      }
    }

    if ('extra_clipboard' in payload) {
      // Validate it is a string
      if (typeof payload.extra_clipboard !== 'string') {
        throw new Error('Invalid payload: extra_clipboard')
      } else {
        // Copy content to clipboard
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(payload.extra_clipboard).catch((err) => {
            // Only log unexpected errors, not permission denials
            if (err.name !== 'NotAllowedError' && !err.message.includes('not allowed')) {
              console.error('Failed to copy text to clipboard:', err)
            }
          })
        }
      }
    }

    if ('extra_reload' in payload) {
      if (!Array.isArray(payload.extra_reload)) {
        throw new Error('Invalid payload: extra_reload')
      }

      if (payload.extra_reload.length) {
        dispatch(api.util.invalidateTags(payload.extra_reload))
      }
    }

  }

  return { handleActionPayload }
}