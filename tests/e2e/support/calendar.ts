import { expect, Locator } from '@playwright/test'

/** clicks a day (`YYYY-MM-DD`) in an open calendar, going month by month to it */
export const clickCalendarDay = async (calendar: Locator, date: string) => {
  const [year, month, day] = date.split('-').map(Number)
  const header = calendar.locator('.date-calendar__current-month')
  for (let step = 0; step < 36; step++) {
    const shown = new Date(`1 ${await header.textContent()}`)
    const diff = (year - shown.getFullYear()) * 12 + (month - 1 - shown.getMonth())
    if (diff === 0) break
    await calendar
      .getByRole('button', { name: diff > 0 ? 'Next Month' : 'Previous Month' })
      .click()
  }
  const target = new Date(year, month - 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  })
  await expect(header).toHaveText(target)
  await calendar
    .locator('.date-calendar__day:not(.date-calendar__day--outside-month)')
    .getByText(String(day), { exact: true })
    .click()
}
