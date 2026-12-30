import { useEffect } from 'react'
import { useGetInboxHasUnreadQuery } from '@shared/api/queries/inbox/getInboxHasUnread'
import { useAppSelector } from '@state/store'

// the icons index.html links to, by selector: base path and extension
const ICONS = [
  ['link[rel="apple-touch-icon"]', '/apple-touch-icon', '.png'],
  ['link[rel="icon"][sizes="32x32"]', '/favicon-32x32', '.png'],
  ['link[rel="icon"][sizes="16x16"]', '/favicon-16x16', '.png'],
  ['link[rel="manifest"]', '/site', '.webmanifest'],
]

// switches the favicon to the one with a dot while the inbox has unread messages
const Favicon = () => {
  const user = useAppSelector((state) => state.user)
  const { data: hasUnread } = useGetInboxHasUnreadQuery(undefined, {
    skip: !user,
    refetchOnFocus: true,
  })

  useEffect(() => {
    const suffix = hasUnread ? '-new' : ''
    for (const [selector, path, extension] of ICONS) {
      const link = document.head.querySelector(selector)
      const href = `${path}${suffix}${extension}`
      if (link && link.getAttribute('href') !== href) link.setAttribute('href', href)
    }
  }, [hasUnread])

  return null
}

export default Favicon
