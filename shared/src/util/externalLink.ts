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

// Navigating the page itself fires beforeunload in Chrome and Firefox, and in Safari it cancels
// running requests and shows an error for a scheme without an app. A hidden frame does neither.
const openInHiddenFrame = (uri: string) => {
  const frame = document.createElement('iframe')
  frame.style.display = 'none'
  frame.src = uri
  document.body.appendChild(frame)
  setTimeout(() => frame.remove(), FRAME_LIFETIME)
}

/**
 * Opens a link of another application, e.g. `ayon-launcher://`, without leaving the page.
 *
 * Browsers do not tell a page if an application opened. 'opened' means that something took the focus
 * or hid the page: the application, the browser's permission prompt, or the user. 'unknown' means that
 * nothing happened in time, which is also normal for an application that opens in the background.
 */
export const openExternalLink = (
  uri: string,
  { timeout = 10_000, open = openInHiddenFrame } = {},
): Promise<ExternalLinkResult> =>
  new Promise((resolve) => {
    const finish = (result: ExternalLinkResult) => {
      clearTimeout(timer)
      stopListening()
      resolve(result)
    }
    const stopListening = onPageLeft(() => finish('opened'))
    const timer = setTimeout(() => finish('unknown'), timeout)
    open(uri)
  })
