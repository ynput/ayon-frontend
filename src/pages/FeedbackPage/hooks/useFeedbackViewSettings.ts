import { useCallback, useEffect, useState } from 'react'
import type { ColumnSizingState, VisibilityState } from '@tanstack/react-table'
import { useViewsContext, useViewUpdateHelper } from '@shared/containers'
import type { QueryFilter } from '@shared/api'
import {
  DEFAULT_WINDOW,
  type FeedbackGroupBy,
  type FeedbackRange,
  type FeedbackViewMode,
  type FeedbackWindow,
} from '../feedbackHelpers'

export type FeedbackViewSettings = {
  filter: QueryFilter
  window: FeedbackWindow
  // the days of a custom window
  range: FeedbackRange | null
  groupBy: FeedbackGroupBy
  viewMode: FeedbackViewMode
  columnVisibility: VisibilityState
  columnSizing: ColumnSizingState
}

const DEFAULTS: FeedbackViewSettings = {
  filter: { operator: 'and', conditions: [] },
  window: DEFAULT_WINDOW,
  range: null,
  groupBy: 'none',
  viewMode: 'feed',
  columnVisibility: {},
  columnSizing: {},
}

type Return = FeedbackViewSettings & {
  onUpdate: (patch: Partial<FeedbackViewSettings>) => void
  isLoadingViews: boolean
}

// every setting is saved in the working view, so the page reopens as it was left
const useFeedbackViewSettings = (): Return => {
  const { viewSettings, isLoadingViews } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const saved = (viewSettings || {}) as Partial<FeedbackViewSettings>

  // shown until the view returns the saved value
  const [local, setLocal] = useState<Partial<FeedbackViewSettings> | null>(null)

  const savedKey = JSON.stringify(saved)
  useEffect(() => {
    setLocal(null)
  }, [savedKey])

  const onUpdate = useCallback(
    (patch: Partial<FeedbackViewSettings>) => {
      if (isLoadingViews) return
      // null once saved: the view's values take over
      void updateViewSettings(patch, setLocal, patch, {
        errorMessage: 'Failed to update the feedback view',
      })
    },
    [updateViewSettings, isLoadingViews],
  )

  return {
    ...DEFAULTS,
    ...saved,
    ...local,
    onUpdate,
    isLoadingViews,
  }
}

export default useFeedbackViewSettings
