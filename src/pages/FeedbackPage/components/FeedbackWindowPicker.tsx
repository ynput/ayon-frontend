import { DateRangeCalendar, DateRangePicker, toDateString } from '@ynput/ayon-react-components'
import {
  formatRange,
  shiftRange,
  WINDOW_PRESETS,
  type FeedbackRange,
  type FeedbackWindow,
} from '../feedbackHelpers'

interface FeedbackWindowPickerProps {
  window: FeedbackWindow
  // the window's days, null for Any time
  range: FeedbackRange | null
  onChange: (window: FeedbackWindow, range: FeedbackRange | null) => void
}

// when the comments were posted: a named window, or days picked in the calendar, and the window
// before and after
const FeedbackWindowPicker = ({ window, range, onChange }: FeedbackWindowPickerProps) => {
  const preset = WINDOW_PRESETS.find(({ value }) => value === window)
  const dates = formatRange(range)
  const label = preset?.label ?? dates

  return (
    <DateRangePicker
      label={label}
      aria-label={`Posted: ${[preset?.label, dates].filter(Boolean).join(', ')}`}
      tooltip={preset && dates ? dates : undefined}
      stepName="window"
      canStep={!!range}
      onStep={(step) => range && onChange('custom', shiftRange(range, step))}
      popoverLabel="Choose when the comments were posted"
    >
      {(close) => (
        <DateRangeCalendar
          presets={WINDOW_PRESETS}
          preset={window}
          onPreset={(value) => (onChange(value as FeedbackWindow, null), close())}
          value={{ from: range?.from, to: range?.to }}
          onChange={({ from, to }) => (onChange('custom', { from, to }), close())}
          max={toDateString(new Date())}
        />
      )}
    </DateRangePicker>
  )
}

export default FeedbackWindowPicker
