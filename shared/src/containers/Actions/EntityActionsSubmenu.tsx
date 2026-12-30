import { useMemo } from 'react'
import { useGetEntitiesDetailsPanelQuery, type BaseActionManifest } from '@shared/api'
import { useContextMenu } from '@shared/containers/ContextMenu/context/context-menu'
import ContextMenuItem from '@shared/containers/ContextMenu/ContextMenuItem'
import type {
  ContextMenuModelItem,
  RenderSubmenu,
} from '@shared/containers/ContextMenu/ContextMenuPopup'
import ActionIcon from './ActionIcon'
import type { EntityActionsMenuContextValue } from './EntityActionsMenuContextInstance'
import { getActionLabel, groupActionsByCategory } from './groupActions'
import { useAvailableActions, type ActionsTarget } from './useAvailableActions'

interface EntityActionsSubmenuProps
  extends Pick<EntityActionsMenuContextValue, 'bundleMode' | 'runAction'> {
  target: ActionsTarget
  filter: (action: BaseActionManifest) => boolean
  emptyLabel: string
  render: RenderSubmenu
}

const NO_ENTITIES: ActionsTarget['entities'] = []

/** The folder or task type of the entities whose menu didn't know it, e.g. an inbox message's folder. */
const useEntitiesWithSubTypes = ({ entities, entityType }: ActionsTarget) => {
  const hasSubType = entityType === 'folder' || entityType === 'task'
  const missing = useMemo(
    () => (hasSubType ? entities.filter((entity) => !entity.entitySubType) : NO_ENTITIES),
    [entities, hasSubType],
  )
  const { data, isFetching } = useGetEntitiesDetailsPanelQuery(
    { entityType: entityType as 'folder' | 'task', entities: missing },
    { skip: !missing.length },
  )
  const withSubTypes = useMemo(() => {
    if (!missing.length) return entities
    if (isFetching) return NO_ENTITIES
    const subTypes = new Map(data?.map((entity) => [entity.id, entity.entitySubType]))
    return entities.map((entity) => ({
      ...entity,
      entitySubType: entity.entitySubType || subTypes.get(entity.id),
    }))
  }, [entities, missing, data, isFetching])
  return { entities: withSubTypes, isFetching }
}

/** The list of the "Actions" or "Open with" item in right-click menus. The actions load when it opens. */
export const EntityActionsSubmenu = ({
  target,
  filter,
  emptyLabel,
  bundleMode,
  runAction,
  render,
}: EntityActionsSubmenuProps) => {
  const { ref } = useContextMenu()
  const { entities, isFetching: isFetchingSubTypes } = useEntitiesWithSubTypes(target)
  const {
    context,
    actions: allActions,
    isFetchingActions,
    isFetchingBundles,
    isError,
  } = useAvailableActions({
    ...target,
    entities,
    bundleMode,
  })
  const isLoading = isFetchingSubTypes || isFetchingActions || isFetchingBundles

  const model = useMemo<ContextMenuModelItem[]>(() => {
    if (isLoading) return [{ label: 'Loading actions...', disabled: true }]
    if (isError) return [{ label: 'Could not load the actions', disabled: true }]
    const actions = allActions.filter(filter)
    if (!actions.length) return [{ label: emptyLabel, disabled: true }]

    return groupActionsByCategory(actions).flatMap((group, index) => [
      // a line between the categories
      ...(index ? [{ separator: true }] : []),
      ...group.actions.map((action) => ({
        label: getActionLabel(action),
        template: (
          <ContextMenuItem
            contextMenuRef={ref}
            command={() => runAction(action, context)}
            data-tooltip={action.description || undefined}
          >
            <ActionIcon icon={action.icon} />
            <span className="context-menu-label">{getActionLabel(action)}</span>
          </ContextMenuItem>
        ),
      })),
    ])
  }, [isLoading, isError, allActions, filter, emptyLabel, context, runAction, ref])

  return <>{render(model)}</>
}
