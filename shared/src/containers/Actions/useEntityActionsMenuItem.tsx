import { useCallback, useContext } from 'react'
import type { ActionContext } from '@shared/api'
import type { ContextMenuItemType } from '@shared/containers/ContextMenu/useCreateContextMenu'
import { EntityActionsMenuContext } from './EntityActionsMenuContextInstance'
import { EntityActionsSubmenu } from './EntityActionsSubmenu'
import type { ActionsTarget } from './useAvailableActions'

export interface ActionsMenuEntity {
  id: string // the name, for a project
  projectName: string
  entityType: ActionContext['entityType']
  // folder, task or product type, `<entity type>:<list type>` for a list. A folder's or task's is
  // looked up when missing; products and lists have no actions without it
  subType?: string | null
}

export interface ActionsMenuOptions {
  // the menu has the "Review" item, which already offers what the Review addon's actions do
  hasReviewMenu?: boolean
}

/**
 * Builds the "Actions" item of an entity's right-click menu: the web actions addons offer for the
 * entities the menu acts on, loaded when its sub-menu opens. An action runs on one type of entity
 * in one project, so there is no item for a mixed selection.
 */
export const useEntityActionsMenuItem = () => {
  const menu = useContext(EntityActionsMenuContext)

  return useCallback(
    (
      entities: ActionsMenuEntity[],
      { hasReviewMenu }: ActionsMenuOptions = {},
    ): ContextMenuItemType | undefined => {
      if (!menu || !entities.length) return undefined
      const [{ entityType, projectName }] = entities
      if (!entityType || !projectName) return undefined
      const isMixed = entities.some(
        (entity) => entity.entityType !== entityType || entity.projectName !== projectName,
      )
      if (isMixed) return undefined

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

      return {
        id: 'web-actions',
        label: 'Actions',
        icon: 'category',
        submenu: (render) => (
          <EntityActionsSubmenu
            {...menu}
            target={target}
            hideReviewActions={hasReviewMenu}
            render={render}
          />
        ),
      }
    },
    [menu],
  )
}
