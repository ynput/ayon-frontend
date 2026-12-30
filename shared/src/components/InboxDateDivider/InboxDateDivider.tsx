import { format, isThisYear, isToday, isYesterday } from 'date-fns'
import * as Styled from './InboxDateDivider.styled'

const getDayLabel = (date: string): string => {
  const dateObj = new Date(date)
  if (isToday(dateObj)) return 'Today'
  if (isYesterday(dateObj)) return 'Yesterday'

  return format(dateObj, isThisYear(dateObj) ? 'd MMMM' : 'd MMMM yyyy')
}

interface InboxDateDividerProps {
  date: string
}

const InboxDateDivider = ({ date }: InboxDateDividerProps) => (
  <Styled.Divider className="inbox-date-divider">{getDayLabel(date)}</Styled.Divider>
)

export default InboxDateDivider
