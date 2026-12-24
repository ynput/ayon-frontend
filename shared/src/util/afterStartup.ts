// how long after start up non essential work waits, so it doesn't compete with loading the page
export const STARTUP_DELAY = 3000
// how much longer it waits on a slow connection, for a page that has not loaded by then
const MAX_EXTRA_WAIT = 10_000

// nothing rendered yet, or AYON's loading page (src/pages/LoadingPage.tsx)
const isPageLoading = () =>
  document.getElementById('root')?.hasChildNodes() === false ||
  !!document.querySelector('[data-loading-page]')

/**
 * Runs `callback` once the page has had time to load: after `delay` ms and when the loading page is
 * gone, at the next idle period (or straight away where requestIdleCallback is missing).
 * Use it for work nobody waits for on load, like third party widgets or rarely used addon code.
 * Returns a function that cancels it.
 */
export const afterStartup = (callback: () => void, delay = STARTUP_DELAY) => {
  let idleId: number | undefined
  const lastTry = performance.now() + delay + MAX_EXTRA_WAIT
  const run = () => {
    if (isPageLoading() && performance.now() < lastTry) timeoutId = setTimeout(run, 100)
    else if ('requestIdleCallback' in window)
      idleId = window.requestIdleCallback(callback, { timeout: 2000 })
    else callback()
  }
  let timeoutId = setTimeout(run, delay)

  return () => {
    clearTimeout(timeoutId)
    if (idleId !== undefined) window.cancelIdleCallback(idleId)
  }
}
