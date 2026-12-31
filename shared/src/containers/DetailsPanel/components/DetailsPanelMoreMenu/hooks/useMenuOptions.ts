import { useMemo } from 'react'
import { entityUrl } from '@ynput/ayon-addon'
import type { PanelTool, PanelToolDivider } from '@shared/components/TabbedPanel'
import type { DeletableEntity } from '@shared/context'
import { pluralize } from '@shared/util'
import {
  isReviewEntityType,
  type EntityActionsMenuContextValue,
  type ReviewMenuItem,
} from '@shared/containers/Actions/EntityActionsMenuContextInstance'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import type { DetailsPanelEntityListsContext, SelectedEntityRef, ListEntityRef } from '../types'

interface UseMenuOptionsParams {
  entityType: string
  entityId?: string
  projectName?: string
  selectedEntities: SelectedEntityRef[]
  // resolved delete target — drives both the delete gate and its label so they
  // stay in sync with whatever is actually deleted (cell selection in the tree table)
  deleteEntities: DeletableEntity[]
  canUploadThumbnail: boolean
  canUploadVersion: boolean
  canOpenPip: boolean
  canOpenViewer: boolean
  canDelete: boolean
  entityListsContext: DetailsPanelEntityListsContext | undefined
  /** the entity's web actions: "Open with" and "Actions" */
  actionsTools: PanelTool[]
  /** the "Review" item, when all entities are of one project */
  buildReviewItem: EntityActionsMenuContextValue['buildReviewItem']
  // items addons contribute (detailsPanel.menuItem slot), shown before "View data"
  /** first in the menu (addon items with position `top`) */
  extraTopItems?: PanelTool[]
  /** after the menu's own actions, above View data and Delete */
  extraItems?: PanelTool[]
  onPip: () => void
  onOpenViewer: () => void
  onUploadThumbnail: () => void
  onUploadVersion: () => void
  onShare: (link: string) => void
  onViewData: () => void
  onDelete: () => void
}

const noop = () => {}

const toMenuItem = ({ command, items, ...item }: ReviewMenuItem): MenuItemType => ({
  ...item,
  onClick: command,
  items: items?.map(toMenuItem),
})

const MENU_DIVIDER: PanelToolDivider = { divider: true }

export interface MenuOptionsResult {
  /** the details panel's "more" menu, as its tools */
  items: PanelTool[]
  shareLink: string | null
}

const buildEntityShareLink = (
  entityType: string,
  entityId: string,
  projectName: string,
): string | null => {
  const url = entityUrl({ entityType, id: entityId, projectName })
  if (!url) return null
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${url}`
}

export const useMenuOptions = ({
  entityType,
  entityId,
  projectName,
  selectedEntities,
  deleteEntities,
  canUploadThumbnail,
  canUploadVersion,
  canOpenPip,
  canOpenViewer,
  canDelete,
  entityListsContext,
  actionsTools,
  buildReviewItem,
  extraTopItems = [],
  extraItems = [],
  onPip,
  onOpenViewer,
  onUploadThumbnail,
  onUploadVersion,
  onShare,
  onViewData,
  onDelete,
}: UseMenuOptionsParams): MenuOptionsResult => {
  const normalizedSelected = useMemo<ListEntityRef[]>(() => {
    if (selectedEntities.length) {
      return selectedEntities
        .filter((e) => !!e?.entityId)
        .map((e) => ({
          entityId: e.entityId,
          entityType: e.entityType || entityType,
          hasReviewables: e.hasReviewables,
        }))
    }
    if (entityId) return [{ entityId, entityType }]
    return []
  }, [selectedEntities, entityId, entityType])

  return useMemo<MenuOptionsResult>(() => {
    const items: PanelTool[] = [...extraTopItems]

    if (canOpenViewer) {
      items.push({
        id: 'open-in-viewer',
        label: 'Open in viewer',
        icon: 'play_circle',
        onClick: onOpenViewer,
      })
    }

    if (canOpenPip) {
      items.push({
        id: 'picture-in-picture',
        label: 'Picture in picture',
        icon: 'picture_in_picture',
        onClick: onPip,
      })
    }

    const listEntityType = normalizedSelected[0]?.entityType || entityType
    // the "Review" item of the right-click menus
    const reviewItem =
      projectName && normalizedSelected.length && isReviewEntityType(listEntityType)
        ? buildReviewItem?.(projectName, listEntityType, normalizedSelected)
        : undefined

    // the order of the right-click menus: "Open with", "Review", "Actions"
    items.push(MENU_DIVIDER, ...actionsTools.filter((tool) => tool.id === 'open-with'))
    if (reviewItem) {
      items.push({
        id: reviewItem.id,
        label: reviewItem.label,
        icon: reviewItem.icon ?? 'subscriptions',
        disabled: reviewItem.disabled,
        onClick: noop,
        items: reviewItem.items?.map(toMenuItem),
      })
    }
    items.push(...actionsTools.filter((tool) => tool.id !== 'open-with'))

    // sections: view, actions, upload, lists and sharing, addon items, data; the menu drops empty ones
    items.push(MENU_DIVIDER)

    if (canUploadThumbnail) {
      items.push({
        id: 'upload-thumbnail',
        label: 'Upload thumbnail',
        icon: 'add_photo_alternate',
        onClick: onUploadThumbnail,
      })
    }

    if (canUploadVersion) {
      items.push({
        id: 'upload-version',
        label: 'Upload version',
        icon: 'upload',
        onClick: onUploadVersion,
      })
    }

    items.push(MENU_DIVIDER)

    if (entityListsContext?.openAddToListDialog && projectName && normalizedSelected.length) {
      const openDialog = entityListsContext.openAddToListDialog

      items.push({
        id: 'add-to-list',
        label: 'Add to list',
        icon: 'list_alt_add',
        onClick: () => openDialog(listEntityType, normalizedSelected),
      })

      // versions/representations can also go to review-session lists; gated on reviewables (YN-0683)
      const isVersionLike = listEntityType === 'version' || listEntityType === 'representation'
      if (!reviewItem && isVersionLike && entityListsContext.hasReviewAddon) {
        const anyHasReviewables = normalizedSelected.some((e) => e.hasReviewables === true)
        items.push({
          id: 'add-to-review-list',
          label: 'Add to session',
          icon: 'list_alt_add',
          disabled: !anyHasReviewables,
          tooltip: anyHasReviewables ? undefined : 'No reviewables on selected version',
          onClick: () => openDialog(listEntityType, normalizedSelected, { isReview: true }),
        })
      }
    }

    const shareTarget = normalizedSelected[0]
    const shareLink =
      shareTarget?.entityId && projectName
        ? buildEntityShareLink(
            shareTarget.entityType || entityType,
            shareTarget.entityId,
            projectName,
          )
        : null
    if (shareLink) {
      items.push({
        id: 'share',
        label: 'Share',
        icon: 'share',
        onClick: () => onShare(shareLink),
      })
    }

    items.push(...extraItems, MENU_DIVIDER)

    items.push({
      id: 'view-data',
      label: 'View data',
      icon: 'database',
      onClick: onViewData,
    })

    // Delete stays at the very bottom, styled as a danger action.
    if (canDelete && deleteEntities.length > 0) {
      const types = new Set(deleteEntities.map((e) => e.entityType))
      const noun = types.size === 1 ? [...types][0] : 'item'
      const label =
        deleteEntities.length === 1
          ? `Delete ${noun}`
          : `Delete ${pluralize(deleteEntities.length, noun)}`
      items.push({
        id: 'delete',
        label,
        icon: 'delete',
        danger: true,
        onClick: onDelete,
      })
    }

    return { items, shareLink }
  }, [
    canOpenPip,
    canOpenViewer,
    canUploadThumbnail,
    canUploadVersion,
    canDelete,
    deleteEntities,
    entityListsContext,
    actionsTools,
    buildReviewItem,
    extraTopItems,
    extraItems,
    projectName,
    normalizedSelected,
    entityType,
    onPip,
    onOpenViewer,
    onUploadThumbnail,
    onUploadVersion,
    onShare,
    onViewData,
    onDelete,
  ])
}
