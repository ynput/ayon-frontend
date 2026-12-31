import { toast } from 'react-toastify'
import type { ListEntityType } from '../components/NewListDialog/NewListDialog'
import type { ListEntityInput, ListSubMenuItem } from '../hooks/useBuildListMenuItems'

export const MIN_REVIEW_VERSION = '0.0.3'
export const MIN_REVIEW_ACTIONS_VERSION = '0.5.0'

export interface ReviewMenuItemProps {
  projectName: string
  entityType: ListEntityType
  entities: ListEntityInput[]
  hasReviewActionsVersion: boolean
  reviewAddonVersion?: string
  openCreateNewList: (
    entityType: ListEntityType,
    selectedEntities: ListEntityInput[],
    entityListType?: string,
  ) => void
  openAddToListDialog: (
    entityType: string,
    entities: ListEntityInput[],
    opts?: { isReview?: boolean },
  ) => void
  executeAction: any
}

/** The "Review" item of an entity's menus. */
export const buildReviewMenuItem = ({
  projectName,
  entityType,
  entities,
  hasReviewActionsVersion,
  reviewAddonVersion,
  openCreateNewList,
  openAddToListDialog,
  executeAction,
}: ReviewMenuItemProps): ListSubMenuItem => {
  const hasAnyNonReviewable =
    entityType === 'version' ? entities.some((v) => v.hasReviewables === false) : false

  const OPEN_REVIEW_SESSION_ACTION_ID_BASE = 'review-create-session-from'
  const openReviewSession = async () => {
    if (!reviewAddonVersion) return toast.error('Review addon not available')

    if ((entityType === 'folder' || entityType === 'task') && !hasReviewActionsVersion) {
      toast.error(
        `Please upgrade Review addon to at least ${MIN_REVIEW_ACTIONS_VERSION} to use this feature with folders and tasks`,
      )
      return
    }

    const loadingToast = toast.loading('Opening review session...')
    try {
      const result = await executeAction({
        identifier: `${OPEN_REVIEW_SESSION_ACTION_ID_BASE}-${entityType}s`,
        actionContext: {
          projectName,
          entityType,
          entityIds: entities.map((v) => v.entityId),
        },
        addonName: 'review',
        addonVersion: reviewAddonVersion,
      }).unwrap()
      const payload = result.payload as { uri?: string; new_tab?: boolean } | undefined
      if (result.success && result?.type === 'redirect' && payload?.uri) {
        toast.update(loadingToast, {
          render: 'Review session created, redirecting...',
          type: 'success',
          isLoading: false,
          autoClose: 3000,
        })
        window.open(payload.uri, '_blank')
      } else {
        toast.update(loadingToast, {
          render: 'Unexpected response from review addon',
          type: 'error',
          isLoading: false,
          autoClose: 5000,
        })
      }
    } catch (error) {
      console.error('Error creating review session', error)
      toast.update(loadingToast, {
        render: 'Error creating review session',
        type: 'error',
        isLoading: false,
        autoClose: 5000,
      })
    }
  }

  // Build review menu items and add a disabled note if any selected version lacks reviewables
  const reviewItems: ListSubMenuItem[] = [
    {
      id: 'open-session',
      label: 'Open in review',
      icon: 'subscriptions',
      command: () => openReviewSession(),
    },
    {
      id: 'create-session',
      label: 'Create new session',
      icon: 'add',
      command: () => {
        if ((entityType === 'folder' || entityType === 'task') && !hasReviewActionsVersion) {
          toast.error(
            `Please upgrade Review addon to at least ${MIN_REVIEW_ACTIONS_VERSION} to use this feature with folders and tasks`,
          )
          return
        }
        openCreateNewList(entityType, entities, 'review-session')
      },
    },
    {
      id: 'add-to-session',
      label: 'Add to review list',
      icon: 'list_alt_add',
      command: () => openAddToListDialog(entityType, entities, { isReview: true }),
    },
  ]

  const disabledLabel =
    entityType === 'version' ? ' (all versions need reviewable)' : ' (need reviewable)'
  const getLabel = (base: string) => (hasAnyNonReviewable ? base + disabledLabel : base)

  return {
    id: 'review',
    label: getLabel('Review'),
    icon: 'subscriptions',
    items: hasAnyNonReviewable ? [] : reviewItems,
    disabled: hasAnyNonReviewable,
  }
}
