import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useExecuteActionMutation } from '@shared/api'
import {
  EntityActionsMenuProvider,
  type EntityActionsMenuProviderProps,
} from '@shared/containers/Actions/EntityActionsMenuProvider'
import { useDetailsPanelContext } from '@shared/context'
import { useGetBundleAddon } from '@shared/hooks'
import { lazyComponent } from '@shared/util/lazyComponent'
import {
  buildReviewMenuItem,
  MIN_REVIEW_ACTIONS_VERSION,
  MIN_REVIEW_VERSION,
} from '@pages/ProjectListsPage/util/reviewMenuItem'
import type { ReviewMenuRequest } from './ReviewMenuDialogs'

// the dialogs and the lists they need load when one opens
const ReviewMenuDialogs = lazyComponent(() =>
  import('./ReviewMenuDialogs').then((m) => m.ReviewMenuDialogs),
)

/**
 * Runs the web actions of right-click menus, with the app's router and bundle mode, and gives every
 * menu the "Review" item, also on pages without a project's lists.
 */
export const AppEntityActionsMenuProvider = ({ children }: { children: ReactNode }) => {
  const { bundleMode } = useDetailsPanelContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const { getBundleAddonVersion } = useGetBundleAddon()
  const [executeAction] = useExecuteActionMutation()
  const [request, setRequest] = useState<ReviewMenuRequest | null>(null)

  const buildReviewItem = useMemo<EntityActionsMenuProviderProps['buildReviewItem']>(() => {
    if (!getBundleAddonVersion('review', { minVersion: MIN_REVIEW_VERSION })) return undefined

    return (projectName, entityType, entities) => {
      const openDialog = (open: ReviewMenuRequest['open']) =>
        setRequest((last) => ({ id: (last?.id ?? 0) + 1, projectName, open }))
      return buildReviewMenuItem({
        projectName,
        entityType,
        entities,
        hasReviewActionsVersion: !!getBundleAddonVersion('review', {
          minVersion: MIN_REVIEW_ACTIONS_VERSION,
        }),
        reviewAddonVersion: getBundleAddonVersion('review'),
        openCreateNewList: (...args) => openDialog((lists) => lists.openCreateNewList(...args)),
        openAddToListDialog: (...args) => openDialog((lists) => lists.openAddToListDialog(...args)),
        executeAction,
      })
    }
  }, [getBundleAddonVersion, executeAction])

  return (
    <EntityActionsMenuProvider
      bundleMode={bundleMode}
      onNavigate={navigate}
      searchParams={searchParams}
      onSetSearchParams={setSearchParams}
      buildReviewItem={buildReviewItem}
    >
      {children}
      {request && <ReviewMenuDialogs request={request} />}
    </EntityActionsMenuProvider>
  )
}
