import { expect, test } from '@playwright/test'
import {
  fromDraft,
  getFirstSide,
  pickDay,
  toDraft,
} from '../../shared/src/components/DateRangePicker/DateRangePickerHelpers'

// The dates of the shared DateRangePicker while its calendar is open: either one can stay empty.

test('a date that is not set stays not set', () => {
  const range = { startDate: '2026-11-17T00:00:00.000Z', endDate: null }
  expect(toDraft(range)).toEqual({ start: '2026-11-17', end: '' })
  expect(fromDraft(toDraft(range))).toEqual(range)
  expect(fromDraft({ start: '', end: '' })).toEqual({ startDate: null, endDate: null })
})

test('the calendar starts with the end only when that is the missing one', () => {
  expect(getFirstSide({ start: '', end: '' })).toBe('start')
  expect(getFirstSide({ start: '2026-11-17', end: '' })).toBe('end')
  expect(getFirstSide({ start: '', end: '2026-11-19' })).toBe('start')
  expect(getFirstSide({ start: '2026-11-17', end: '2026-11-19' })).toBe('start')
})

test('the start never comes after the end', () => {
  const days = { start: '2026-11-17', end: '2026-11-19' }
  expect(pickDay(days, 'start', '2026-11-18')).toEqual({ start: '2026-11-18', end: '2026-11-19' })
  expect(pickDay(days, 'start', '2026-11-25')).toEqual({ start: '2026-11-25', end: '2026-11-25' })
  expect(pickDay(days, 'end', '2026-11-10')).toEqual({ start: '2026-11-10', end: '2026-11-10' })
  expect(pickDay({ start: '', end: '' }, 'end', '2026-11-10')).toEqual({
    start: '',
    end: '2026-11-10',
  })
})
