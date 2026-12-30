import { formatDistanceToNow, isSameDay, isValid, addDays } from 'date-fns'

/** How a due date reads in a list ("Today", "Tomorrow", "in 3 days"), and whether it has passed. */
export const getDueDate = (dueDate?: string | null): { label: string; isLate: boolean } => {
  const date = dueDate ? new Date(dueDate) : null
  if (!date || !isValid(date)) return { label: '', isLate: false }

  const now = new Date()
  const isLate = date < now
  if (isSameDay(date, now)) return { label: 'Today', isLate }
  if (isSameDay(date, addDays(now, 1))) return { label: 'Tomorrow', isLate }
  return { label: formatDistanceToNow(date, { addSuffix: true }).replace('about ', ''), isLate }
}
