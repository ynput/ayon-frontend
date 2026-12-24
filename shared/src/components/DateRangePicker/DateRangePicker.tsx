import { FC, SyntheticEvent } from 'react'
import clsx from 'clsx'
import { format, isValid, parseISO } from 'date-fns'
import { DateRangeCalendar } from '@ynput/ayon-react-components'
import { fromDay, toDay } from '../../containers/ProjectTreeTable/widgets/DateWidgetHelpers'
import { formatUTCDate } from '../../util/formatUTCDate'
import { BLOCK_DIALOG_CLOSE_CLASS } from '../LinksManager/CellEditingDialog'
import * as Styled from './DateRangePicker.styled'

export interface DateRange {
  startDate: string | null
  endDate: string | null
}

export interface DateRangePickerProps {
  /** Current date range value */
  value: DateRange
  /** Callback when both days are picked, or the dates are cleared */
  onChange: (range: DateRange) => void
  /** @deprecated the calendar always stays inside the window */
  align?: 'left' | 'right'
  /** Whether the picker is disabled */
  disabled?: boolean
  /** Additional class name for the container */
  className?: string
  /** Format for displaying dates (default: 'MMM d') */
  displayFormat?: string
  /** Minimum selectable date */
  minDate?: Date
  /** Maximum selectable date */
  maxDate?: Date
}

const formatDay = (value: string | null, displayFormat: string) => {
  const date = value ? parseISO(value) : undefined
  return date && isValid(date) ? formatUTCDate(date, displayFormat) : ''
}

// The calendar is in a portal: React bubbles its events to the row or dialog that the button is in
const stopFromCalendar = (event: SyntheticEvent) => {
  if (!event.currentTarget.contains(event.target as Node)) event.stopPropagation()
}

/** Small button with a range of dates, for rows and lists: ARC's calendar picks the first and last day. */
export const DateRangePicker: FC<DateRangePickerProps> = ({
  value,
  onChange,
  disabled,
  className,
  displayFormat = 'MMM d',
  minDate,
  maxDate,
}) => {
  const label = [value.startDate, value.endDate]
    .map((date) => formatDay(date, displayFormat))
    .filter(Boolean)
    .join(' - ')

  return (
    <Styled.Container
      className={clsx(BLOCK_DIALOG_CLOSE_CLASS, className)}
      onClick={(event) => event.stopPropagation()}
      onMouseDown={stopFromCalendar}
      onKeyDown={stopFromCalendar}
    >
      <Styled.Picker
        className={clsx({ empty: !label })}
        icon="calendar_add_on"
        label={label}
        aria-label={label ? `Dates: ${label}` : 'Set dates'}
        disabled={disabled}
      >
        {(close) => (
          <Styled.Content className={BLOCK_DIALOG_CLOSE_CLASS}>
            <DateRangeCalendar
              monthsShown={1}
              value={{
                from: toDay(value.startDate ?? undefined),
                to: toDay(value.endDate ?? undefined),
              }}
              min={minDate && format(minDate, 'yyyy-MM-dd')}
              max={maxDate && format(maxDate, 'yyyy-MM-dd')}
              onChange={({ from, to }) => {
                onChange({ startDate: fromDay(from), endDate: fromDay(to) })
                close()
              }}
            />
            {label && (
              <Styled.ClearButton
                variant="text"
                onClick={() => {
                  onChange({ startDate: null, endDate: null })
                  close()
                }}
              >
                Clear dates
              </Styled.ClearButton>
            )}
          </Styled.Content>
        )}
      </Styled.Picker>
    </Styled.Container>
  )
}
