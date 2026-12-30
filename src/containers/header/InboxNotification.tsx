import { Link } from 'react-router-dom'
import { HeaderButton } from '@shared/components'
import clsx from 'clsx'
import { useGetInboxHasUnreadQuery } from '@shared/api/queries/inbox/getInboxHasUnread'

const InboxNotificationIcon = () => {
  // reading or clearing messages sends no event, so another tab catches up when it gets focus
  const { data: hasUnread } = useGetInboxHasUnreadQuery(undefined, { refetchOnFocus: true })

  return (
    <Link to="/inbox/important">
      <HeaderButton icon="inbox" variant="nav" className={clsx({ notification: hasUnread })} />
    </Link>
  )
}

export default InboxNotificationIcon
