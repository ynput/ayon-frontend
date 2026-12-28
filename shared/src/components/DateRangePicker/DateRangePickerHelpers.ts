import { fromDay, toDay } from '../../containers/ProjectTreeTable/widgets/DateWidgetHelpers'
import type { DateRange } from './DateRangePicker'

export type DateSide = 'start' | 'end'

/** the days being picked, `YYYY-MM-DD`; empty for a date that is not set */
export type DraftDays = Record<DateSide, string>

export const toDraft = ({ startDate, endDate }: DateRange): DraftDays => ({
  start: toDay(startDate ?? undefined),
  end: toDay(endDate ?? undefined),
})

export const fromDraft = ({ start, end }: DraftDays): DateRange => ({
  startDate: start ? fromDay(start) : null,
  endDate: end ? fromDay(end) : null,
})

/** the start is picked first, unless only the end is missing */
export const getFirstSide = ({ start, end }: DraftDays): DateSide =>
  start && !end ? 'end' : 'start'

/** sets one date; the other one moves along when the start would come after the end */
export const pickDay = (days: DraftDays, side: DateSide, day: string): DraftDays => {
  const next = { ...days, [side]: day }
  return next.start && next.end && next.start > next.end ? { start: day, end: day } : next
}
