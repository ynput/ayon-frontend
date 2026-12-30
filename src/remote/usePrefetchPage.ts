import { useEffect } from 'react'
import { prefetchPiece } from '@ynput/ayon-addon'
import type { Loader } from '@ynput/ayon-addon'

/** Starts to load an addon page's code while AYON still loads what goes around it, e.g. the project. */
export const usePrefetchPage = (page: { component: Loader<unknown> } | undefined) => {
  useEffect(() => prefetchPiece(page?.component), [page])
}
