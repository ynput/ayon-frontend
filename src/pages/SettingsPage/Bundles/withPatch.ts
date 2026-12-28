import type { UpdateBundleApiArg } from '@shared/api'

// `patch` shows the change in the list right away (updateBundles.ts), it is not sent
const withPatch = <Bundle extends { name: string }>(args: UpdateBundleApiArg, patch: Bundle) => ({
  ...args,
  patch,
})

export default withPatch
