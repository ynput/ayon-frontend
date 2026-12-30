import { useContext, useMemo } from 'react'
import type { ActionContext } from '@shared/api'
import type { PanelToolItem } from '@shared/components/TabbedPanel'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import { MENU_DIVIDER } from '@shared/components/Menu/menuSections'
import { EntityActionsMenuContext } from '@shared/containers/Actions/EntityActionsMenuContextInstance'
import {
  getActionLabel,
  groupActionsByCategory,
  isReviewMenuAction,
} from '@shared/containers/Actions/groupActions'
import { useAvailableActions } from '@shared/containers/Actions/useAvailableActions'
import type { SelectedEntityRef } from '../types'

const noop = () => {}

interface WebActionsToolProps {
  entityType: string
  entities: SelectedEntityRef[]
  entitySubTypes?: string[]
}

/**
 * The "Actions" sub-menu of the details panel's "more" menu. The panel's header shows the same
 * actions, so this asks for them with the same arguments: one request for both.
 */
export const useWebActionsTool = ({
  entityType,
  entities,
  entitySubTypes,
}: WebActionsToolProps): PanelToolItem | undefined => {
  const menu = useContext(EntityActionsMenuContext)
  // an action runs in one project
  const isOneProject = new Set(entities.map((entity) => entity.projectName)).size === 1
  const isShown = !!menu && isOneProject

  const targetKey = JSON.stringify(
    isShown ? entities.map((e) => [e.entityId, e.projectName, e.subType]) : [],
  )
  const target = useMemo(
    () =>
      (JSON.parse(targetKey) as [string, string, string | null][]).map(
        ([id, projectName, subType]) => ({ id, projectName, entitySubType: subType || undefined }),
      ),
    [targetKey],
  )
  const { context, actions, isFetchingActions, isFetchingBundles, isError } = useAvailableActions({
    entities: target,
    entityType: entityType as ActionContext['entityType'],
    entitySubTypes,
    bundleMode: menu?.bundleMode ?? 'production',
  })
  const isLoading = isFetchingActions || isFetchingBundles

  return useMemo(() => {
    if (!menu || !target.length) return undefined

    const note = (label: string): MenuItemType[] => [{ id: 'no-actions', label, disabled: true }]
    const shown = actions.filter((action) => !isReviewMenuAction(action))
    const items = isLoading
      ? note('Loading actions...')
      : isError
      ? note('Could not load the actions')
      : !shown.length
      ? note('No actions available')
      : groupActionsByCategory(shown).flatMap((group, index) => [
          // a line between the categories
          ...(index ? [MENU_DIVIDER] : []),
          ...group.actions.map(
            (action): MenuItemType => ({
              id: action.identifier,
              label: getActionLabel(action),
              ...(action.icon?.type === 'url'
                ? { img: action.icon.url ?? undefined }
                : { icon: action.icon?.name || 'category' }),
              'data-tooltip': action.description || undefined,
              onClick: () => menu.runAction(action, context),
            }),
          ),
        ])

    return { id: 'web-actions', label: 'Actions', icon: 'category', onClick: noop, items }
  }, [menu, target, actions, context, isLoading, isError])
}
