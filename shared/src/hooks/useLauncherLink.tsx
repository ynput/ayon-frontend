import { toast } from 'react-toastify'
import { useLazyGetLauncherActionsQuery } from '@shared/api'
import { LauncherToast } from '@shared/components/LauncherToast'
import { useGlobalContext } from '@shared/context'
import { onPageLeft, openExternalLink } from '@shared/util/externalLink'

const TOAST_ID = 'launcher-not-responding'
const RECHECK_INTERVAL = 3000

// only the last launch shows the message
let lastLaunch = 0

const getToken = (uri: string) => {
  try {
    return new URL(uri).searchParams.get('token')
  } catch {
    return null
  }
}

/**
 * Opens an `ayon-launcher://` link. The launcher often runs without a window, so a page that keeps
 * its focus says nothing. The message shows only when the server also says that no launcher took the
 * action, and closes when one does or when the page loses focus.
 */
export const useLauncherLink = ({ onNavigate }: { onNavigate: (uri: string) => void }) => {
  // the result is read where it is asked for: no renders for it
  const [getPendingActions] = useLazyGetLauncherActionsQuery({ selectFromResult: () => ({}) })
  const { user } = useGlobalContext()

  return async (uri: string) => {
    const launch = ++lastLaunch
    toast.dismiss(TOAST_ID)

    const result = await openExternalLink(uri)
    const token = getToken(uri)
    if (result === 'opened' || !token || !user?.name || launch !== lastLaunch) return

    const isPending = async () => {
      const { data: pendingTokens } = await getPendingActions({ user: user.name })
      return !!pendingTokens?.includes(token)
    }
    if (!(await isPending()) || launch !== lastLaunch) return

    toast.info(<LauncherToast onDownload={() => onNavigate('/account/downloads')} />, {
      toastId: TOAST_ID,
      autoClose: 15_000,
    })

    // not in the toast's onClose: StrictMode calls that as soon as the toast opens
    const stop = () => {
      clearInterval(recheck)
      stopListening()
    }
    const close = () => {
      stop()
      toast.dismiss(TOAST_ID)
    }
    const stopListening = onPageLeft(close)
    const recheck = setInterval(async () => {
      if (launch !== lastLaunch || !toast.isActive(TOAST_ID)) return stop()
      if (!(await isPending()) && launch === lastLaunch) close()
    }, RECHECK_INTERVAL)
  }
}
