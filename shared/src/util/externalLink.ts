export type ExternalLinkResult = 'opened' | 'unknown'

// a permission prompt can stay open for a while, and its frame has to live as long as the prompt
const FRAME_LIFETIME = 60_000

/** Calls back when the page loses focus or is hidden. Returns the function that stops listening. */
export const onPageLeft = (callback: () => void): (() => void) => {
  let blurCheck: ReturnType<typeof setTimeout>
  const onBlur = () => {
    // focus that moves into an iframe of the page also blurs the window. hasFocus is only right after
    // the event.
    clearTimeout(blurCheck)
    blurCheck = setTimeout(() => {
      if (!document.hasFocus()) callback()
    })
  }
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') callback()
  }
  window.addEventListener('blur', onBlur)
  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    clearTimeout(blurCheck)
    window.removeEventListener('blur', onBlur)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

// In Chrome and Edge the page stays when it navigates to such a link, and a proxy's
// Content-Security-Policy can block frames. In Safari that navigation cancels running requests and
// shows an error page for a scheme without an app; Firefox shows one too. A hidden frame does not.
const openLink = (uri: string) => {
  if ('chrome' in window) {
    window.location.href = uri
    return
  }
  const frame = document.createElement('iframe')
  frame.style.display = 'none'
  frame.src = uri
  document.body.appendChild(frame)
  setTimeout(() => frame.remove(), FRAME_LIFETIME)
}

// browsers can block a link opened from a tab in the background
const whenVisible = (callback: () => void) => {
  if (document.visibilityState !== 'hidden') return callback()
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') return
    document.removeEventListener('visibilitychange', onVisibilityChange)
    callback()
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
}

/**
 * Opens a link of another application, e.g. `ayon-launcher://`, without leaving the page.
 *
 * Browsers do not tell a page if an application opened. 'unknown' means that nothing took the focus
 * for `wait` ms, counted again each time the focus comes back, e.g. from the browser's permission
 * prompt. That is also normal for an application that opens in the background. 'opened' means that
 * the focus stayed away: in the application, or wherever the user went.
 */
export const openExternalLink = (
  uri: string,
  { wait = 10_000, awayLimit = 120_000, open = openLink } = {},
): Promise<ExternalLinkResult> =>
  new Promise((resolve) => {
    whenVisible(() => {
      let waitTimer: ReturnType<typeof setTimeout>
      const finish = (result: ExternalLinkResult) => {
        clearTimeout(waitTimer)
        clearTimeout(awayTimer)
        stopListening()
        window.removeEventListener('focus', startWait)
        resolve(result)
      }
      const startWait = () => {
        clearTimeout(waitTimer)
        waitTimer = setTimeout(() => finish('unknown'), wait)
      }
      const awayTimer = setTimeout(() => finish('opened'), awayLimit)
      const stopListening = onPageLeft(() => clearTimeout(waitTimer))
      window.addEventListener('focus', startWait)
      if (document.hasFocus()) startWait()
      open(uri)
    })
  })
