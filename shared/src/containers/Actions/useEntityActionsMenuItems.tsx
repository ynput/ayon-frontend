import { useCallback, useContext } from 'react'
import type { ActionContext } from '@shared/api'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu/useCreateContextMenu'
import { getBundleModeProps } from './bundleModeItem'
import { EntityActionsMenuContext, isReviewEntityType } from './EntityActionsMenuContextInstance'
import { EntityActionsSubmenu } from './EntityActionsSubmenu'
import { isOpenWithAction, isReviewMenuAction } from './groupActions'
import type { ActionsTarget } from './useAvailableActions'

export interface ActionsMenuEntity {
  id: string // the name, for a project
  projectName: string
  entityType: ActionContext['entityType']
  // folder, task or product type, `<entity type>:<list type>` for a list. Without it, folders,
  // tasks, products and lists have no actions
  subType?: string | null
  hasReviewables?: boolean // of a version
}

export interface ActionsMenuOptions {
  // the page adds the "Review" item itself
  hasReviewMenu?: boolean
}

/**
 * Builds the web action items of an entity's right-click menu, for the entities the menu acts on:
 * - "Open with", for a single task (an application opens one): the applications of the Applications
 *   addon
 * - "Actions": the other actions addons offer
 * - "Review", for folders, tasks and versions, unless the page has it: what the Review addon's
 *   actions for them do, so "Actions" leaves those out
 * The actions load when one of the sub-menus opens. An action runs on one type of entity in one
 * project, so there are no items for a mixed selection.
 */
export const useEntityActionsMenuItems = () => {
  const menu = useContext(EntityActionsMenuContext)

  return useCallback(
    (
      entities: ActionsMenuEntity[],
      { hasReviewMenu }: ActionsMenuOptions = {},
    ): ContextMenuItemType[] => {
      if (!menu || !entities.length) return []
      const [{ entityType, projectName }] = entities
      if (!entityType || !projectName) return []
      const isMixed = entities.some(
        (entity) => entity.entityType !== entityType || entity.projectName !== projectName,
      )
      if (isMixed) return []

      const unique = [...new Map(entities.map((entity) => [entity.id, entity])).values()]
      const target: ActionsTarget = {
        entityType,
        entities: unique.map(({ id, subType }) => ({
          id,
          projectName,
          entitySubType: subType || undefined,
        })),
        projectActionsProjectName: entityType === 'project' ? projectName : undefined,
      }

      const reviewItem =
        !hasReviewMenu && isReviewEntityType(entityType)
          ? menu.buildReviewItem?.(
              projectName,
              entityType,
              unique.map(({ id, hasReviewables }) => ({
                entityId: id,
                entityType,
                hasReviewables,
              })),
            )
          : undefined
      const hideReviewActions = hasReviewMenu || !!reviewItem

      const actionsItem: ContextMenuItemType = {
        id: 'web-actions',
        label: 'Actions',
        icon: 'category',
        ...getBundleModeProps(menu.bundleMode),
        submenu: (render) => (
          <EntityActionsSubmenu
            bundleMode={menu.bundleMode}
            runAction={menu.runAction}
            target={target}
            filter={(action) =>
              !isOpenWithAction(action) && !(hideReviewActions && isReviewMenuAction(action))
            }
            emptyLabel="No actions available"
            render={render}
          />
        ),
      }
      const items = reviewItem ? [actionsItem, reviewItem] : [actionsItem]
      if (entityType !== 'task' || unique.length > 1) return items

      const openWithItem: ContextMenuItemType = {
        id: 'open-with',
        label: 'Open with',
        icon: 'apps',
        ...getBundleModeProps(menu.bundleMode),
        submenu: (render) => (
          <EntityActionsSubmenu
            bundleMode={menu.bundleMode}
            runAction={menu.runAction}
            target={target}
            filter={isOpenWithAction}
            emptyLabel="No applications available"
            render={render}
          />
        ),
      }
      return [openWithItem, ...items]
    },
    [menu],
  )
}
