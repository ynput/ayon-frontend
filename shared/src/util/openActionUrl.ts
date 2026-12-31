/**
 * For a page that is not AYON's own (the browser extension): action results name AYON's pages and
 * files by path, which there would be the page's own address.
 */
export interface ActionUrlHost {
  /** AYON's address */
  serverUrl: string
  /** opens a full URL, e.g. in a new browser tab: the page itself has to stay */
  openUrl: (url: string) => void
}

/** Opens the URL an action redirects to. */
export const openActionUrl = (uri: string, newTab: boolean, host?: ActionUrlHost) => {
  if (host) host.openUrl(new URL(uri, host.serverUrl).href)
  else window.open(uri, newTab ? '_blank' : '_self')
}

/** Downloads the file an action answers with. */
export const downloadActionFile = (uri: string, host?: ActionUrlHost) => {
  if (host) return host.openUrl(new URL(uri, host.serverUrl).href)

  // a hidden link that is clicked
  const link = document.createElement('a')
  link.href = new URL(uri, window.location.origin).href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  // Set download attribute if it's a direct file download
  // If it's an API endpoint that handles the download, this is still good
  link.download = ''
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
