import { FC, SyntheticEvent, useState } from 'react'
import clsx from 'clsx'
import { format, isValid, parseISO } from 'date-fns'
import { DateRangeCalendar, Icon } from '@ynput/ayon-react-components'
import { formatUTCDate } from '../../util/formatUTCDate'
import { BLOCK_DIALOG_CLOSE_CLASS } from '../LinksManager/CellEditingDialog'
import {
  DateSide,
  DraftDays,
  fromDraft,
  getFirstSide,
  pickDay,
  toDraft,
} from './DateRangePickerHelpers'
import * as Styled from './DateRangePicker.styled'

export interface DateRange {
  startDate: string | null
  endDate: string | null
}

export interface DateRangePickerProps {
  /** Current date range value */
  value: DateRange
  /** Callback when the calendar closes with other dates: both, one of them or none */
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

const SIDES: { side: DateSide; name: string }[] = [
  { side: 'start', name: 'Start' },
  { side: 'end', name: 'End' },
]

/**
 * Small button with a range of dates, for rows and lists. A click in the calendar sets the start, the
 * next one the end. Either date can also be set or cleared alone.
 */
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

  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState<DraftDays>({ start: '', end: '' })
  const [side, setSide] = useState<DateSide>('start')

  const open = () => {
    const days = toDraft(value)
    setDraft(days)
    setSide(getFirstSide(days))
    setIsOpen(true)
  }

  // however it closes, the dates picked so far are kept
  const close = (days = draft) => {
    setIsOpen(false)
    const saved = toDraft(value)
    if (days.start !== saved.start || days.end !== saved.end) onChange(fromDraft(days))
  }

  const pick = (day: string) => {
    const days = pickDay(draft, side, day)
    if (side === 'end') return close(days)
    setDraft(days)
    setSide('end')
  }

  const clearSide = (cleared: DateSide) => {
    setDraft({ ...draft, [cleared]: '' })
    setSide(cleared)
  }

  const { startDate, endDate } = fromDraft(draft)
  const draftDates = { start: startDate, end: endDate }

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
        open={isOpen}
        onOpenChange={(next) => (next ? open() : close())}
      >
        {() => (
          <Styled.Content className={BLOCK_DIALOG_CLOSE_CLASS}>
            <Styled.Sides>
              {SIDES.map(({ side: id, name }) => (
                <Styled.Side key={id} className={clsx({ active: id === side })}>
                  <button type="button" aria-pressed={id === side} onClick={() => setSide(id)}>
                    <span>{name}</span>
                    {formatDay(draftDates[id], displayFormat) || 'Not set'}
                  </button>
                  {draft[id] && (
                    <button
                      type="button"
                      className="clear"
                      aria-label={`Clear ${name.toLowerCase()} date`}
                      onClick={(event) => {
                        // this button goes away: keep the focus here, so Escape closes the calendar
                        const sideButton = event.currentTarget.previousElementSibling
                        if (sideButton instanceof HTMLElement) sideButton.focus()
                        clearSide(id)
                      }}
                    >
                      <Icon icon="close" />
                    </button>
                  )}
                </Styled.Side>
              ))}
            </Styled.Sides>
            <DateRangeCalendar
              // each click is one date: the start or the end, not a whole range
              selectsRange={false}
              monthsShown={1}
              value={{ from: draft.start || draft.end, to: draft.end || draft.start }}
              min={minDate && format(minDate, 'yyyy-MM-dd')}
              max={maxDate && format(maxDate, 'yyyy-MM-dd')}
              onChange={({ from }) => pick(from)}
            />
            {(draft.start || draft.end) && (
              <Styled.ClearButton variant="text" onClick={() => close({ start: '', end: '' })}>
                Clear dates
              </Styled.ClearButton>
            )}
          </Styled.Content>
        )}
      </Styled.Picker>
    </Styled.Container>
  )
}
