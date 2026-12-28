import { formatDistanceToNow } from 'date-fns'

const HOUR = 60 * 60 * 1000

/** how long the trial has left, for the banner */
const getTrialDates = (trialEnd: Date) => {
  const hoursLeft = (trialEnd.getTime() - Date.now()) / HOUR

  return {
    formatted: formatDistanceToNow(trialEnd).replace(/^about /, ''),
    oneDay: hoursLeft < 24,
    oneHour: hoursLeft < 1,
  }
}

export default getTrialDates
