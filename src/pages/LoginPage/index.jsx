import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { LoginPage as SharedLoginPage } from '@shared/components/LoginPage'
import { login } from '@state/user'
import LoadingPage from '../LoadingPage'

const OPEN_LINK = 'ayon-review-open-link'
const OPEN_LINK_TTL = 60_000
const isReviewSession = (path) => /^\/projects\/[^/]+\/reviews\/[^/]+$/.test(path)

// Review consumes this on arrival. Clean up if the addon never mounts or is an older version.
if (isReviewSession(window.location.pathname)) {
  const clearOpenLink = () => {
    try {
      sessionStorage.removeItem(OPEN_LINK)
    } catch {
      // Storage may be blocked.
    }
  }
  window.addEventListener('pagehide', clearOpenLink, { once: true })
  window.setTimeout(clearOpenLink, OPEN_LINK_TTL)
}

// The login page is in shared (addons' standalone dev shell signs in with it too); the app
// stores the session in its user state.
const LoginPage = (props) => {
  const dispatch = useDispatch()
  // The shared login page strips the query string before making the request.
  const [token] = useState(() =>
    window.location.pathname === '/login/_token'
      ? new URLSearchParams(window.location.search).get('q')
      : null,
  )

  const onLogin = (result) => {
    const { user, redirectUrl: path } = result
    if (
      token?.startsWith('review.') &&
      user?.name &&
      !user.data?.isGuest &&
      isReviewSession(path)
    ) {
      try {
        sessionStorage.setItem(
          OPEN_LINK,
          JSON.stringify({ token, path, user: user.name, expires: Date.now() + OPEN_LINK_TTL }),
        )
      } catch {
        // Storage is optional. Sign-in must still complete without the copy action.
      }
    }
    dispatch(login(result))
  }

  return <SharedLoginPage {...props} onLogin={onLogin} loading={<LoadingPage />} />
}

export default LoginPage
