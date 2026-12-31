import { useContext, useMemo } from 'react'
import type { ActionContext, BaseActionManifest } from '@shared/api'
import type { PanelToolItem } from '@shared/components/TabbedPanel'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import { MENU_DIVIDER } from '@shared/components/Menu/menuSections'
import { EntityActionsMenuContext } from '@shared/containers/Actions/EntityActionsMenuContextInstance'
import { getBundleModeProps } from '@shared/containers/Actions/bundleModeItem'
import {
  getActionLabel,
  groupActionsByCategory,
  isOpenWithAction,
  isReviewMenuAction,
} from '@shared/containers/Actions/groupActions'
import { useAvailableActions } from '@shared/containers/Actions/useAvailableActions'
import type { SelectedEntityRef } from '../types'

const noop = () => {}

interface WebActionsToolsProps {
  entityType: string
  entities: SelectedEntityRef[]
  entitySubTypes?: string[]
  /** the menu's "Review" item has these */
  hideReviewActions: boolean
}

/**
 * The "Open with" (the applications a task opens in, when there are any) and "Actions" sub-menus of the details panel's "more" menu. The panel's header shows the same
 * actions, so this asks for them with the same arguments: one request for both.
 */
export const useWebActionsTools = ({
  entityType,
  entities,
  entitySubTypes,
  hideReviewActions,
}: WebActionsToolsProps): PanelToolItem[] => {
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
    if (!menu || !target.length) return []

    // an id for each: an open sub-menu only updates when its items' ids change
    const note = (id: string, label: string): MenuItemType[] => [{ id, label, disabled: true }]
    const toItem = (action: BaseActionManifest): MenuItemType => ({
      id: action.identifier,
      label: getActionLabel(action),
      ...(action.icon?.type === 'url'
        ? { img: action.icon.url ?? undefined }
        : { icon: action.icon?.name || 'category' }),
      'data-tooltip': action.description || undefined,
      onClick: () => menu.runAction(action, context),
    })
    const openWith = groupActionsByCategory(actions.filter(isOpenWithAction)).flatMap(
      (group) => group.actions,
    )
    const shown = actions.filter(
      (action) => !isOpenWithAction(action) && !(hideReviewActions && isReviewMenuAction(action)),
    )
    const items = isLoading
      ? note('actions-loading', 'Loading actions...')
      : isError
      ? note('actions-error', 'Could not load the actions')
      : !shown.length
      ? note('no-actions', 'No actions available')
      : groupActionsByCategory(shown).flatMap((group, index) => [
          // a line between the categories
          ...(index ? [MENU_DIVIDER] : []),
          ...group.actions.map(toItem),
        ])

    const buttonProps = getBundleModeProps(menu.bundleMode)
    return [
      ...(openWith.length && !isLoading && !isError
        ? [
            {
              id: 'open-with',
              label: 'Open with',
              icon: 'apps',
              onClick: noop,
              items: openWith.map(toItem),
              buttonProps,
            },
          ]
        : []),
      { id: 'web-actions', label: 'Actions', icon: 'category', onClick: noop, items, buttonProps },
    ]
  }, [menu, target, actions, context, isLoading, isError, hideReviewActions])
}
