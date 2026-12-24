import type { YnputCloudSubscriptionModel } from '@shared/api'

/** when the trial ends (or ended), undefined for a studio that is not on a trial */
const getTrialEnd = (subscriptions?: YnputCloudSubscriptionModel[]): Date | undefined => {
  const ayonSubs = subscriptions?.filter((s) => s.productType === 'ayon')

  // a paid subscription next to it means the trial is over
  if (ayonSubs?.some((s) => !s.trialEnd)) return undefined

  const trialEnd = ayonSubs?.[0]?.trialEnd
  return trialEnd ? new Date(trialEnd) : undefined
}

export default getTrialEnd
