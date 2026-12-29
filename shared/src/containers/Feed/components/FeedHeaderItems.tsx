// What addons contribute to the Activity tab's header (activityFeed.headerItem slot,
// @ynput/ayon-addon): items of its "more" menu, which works like the details panel's, and buttons
// drawn like the header's search button. AddonButton does what a button's item asks on click, or
// renders the addon's own component. An action of the feed that isn't a button in the header goes
// in the menu's tools; without items there is no menu.
import { useMemo } from 'react'
import styled from 'styled-components'
import { navigate, useContributions } from '@ynput/ayon-addon'
import type { Contribution, SlotMap } from '@ynput/ayon-addon'
import { menuItemsAt } from '@ynput/ayon-addon/host'
import { Button } from '@ynput/ayon-react-components'
import type { IconType } from '@ynput/ayon-react-components'
import { AddonButton } from '@shared/components/AddonLayout/AddonButton'
import { PanelTools } from '@shared/components/TabbedPanel'
import type { PanelToolButtonProps } from '@shared/components/TabbedPanel'
import { useAddonMenuTools } from '@shared/containers/DetailsPanel/components/DetailsPanelMoreMenu/hooks/useAddonMenuTools'
import type { QueryFilter } from '@shared/api'

const SLOT = 'activityFeed.headerItem'

// not the panel's "More actions": both menus can show at once
const moreButtonProps: PanelToolButtonProps = {
  'data-tooltip': 'More activity actions',
  'aria-label': 'More activity actions',
  'data-ayon-trigger': SLOT,
}

// a menu, a popover and the addon's own component need a button of their own to show from
const isMenuItem = (item: Contribution<typeof SLOT>) =>
  !item.pinned && !!(item.run || item.dialog || item.to)

// the size of the header's search button
export const HeaderButton = styled(Button)`
  &.hasIcon {
    padding: 4px;
  }
`

interface FeedHeaderItemsProps {
  projectName: string
  entityType: string
  entities: { id: string; projectName?: string; name?: string; label?: string | null }[]
  filter: QueryFilter
  entityListId?: string
}

export const FeedHeaderItems = ({
  projectName,
  entityType,
  entities,
  filter,
  entityListId,
}: FeedHeaderItemsProps) => {
  const { contributions } = useContributions(SLOT)
  const buttons = useMemo(() => {
    const items = contributions.filter(
      (item) =>
        !isMenuItem(item) && (!item.entityTypes?.length || item.entityTypes.includes(entityType)),
    )
    return [...menuItemsAt(items, 'top'), ...menuItemsAt(items, 'bottom')]
  }, [contributions, entityType])
  const menuItems = useMemo(() => contributions.filter(isMenuItem), [contributions])
  const context = useMemo(
    () => ({
      projectName,
      entityType,
      entities: entities.map((e) => ({
        id: e.id,
        entityType,
        projectName: e.projectName || projectName,
        name: e.name,
        label: e.label || undefined,
      })),
      // the SDK's own copy of the type
      filter: filter as SlotMap[typeof SLOT]['context']['filter'],
      entityListId,
      navigate,
    }),
    [projectName, entityType, entities, filter, entityListId],
  )

  const { top, bottom } = useAddonMenuTools(menuItems, context)

  return (
    <>
      {buttons.map((item) => (
        <AddonButton
          key={item.key}
          contribution={item}
          context={context}
          renderButton={({ ref, active, onClick, onMouseEnter }) => (
            <HeaderButton
              ref={ref}
              // addons name any Material Symbols icon
              icon={item.icon as IconType}
              variant="text"
              selected={active}
              className="addon-feed-header-item"
              data-tooltip={item.tooltip || item.label}
              data-tooltip-delay={0}
              aria-label={item.label}
              data-addon-item={item.key}
              onClick={onClick}
              onMouseEnter={onMouseEnter}
            />
          )}
        />
      ))}
      <PanelTools tools={[...top, ...bottom]} moreButtonProps={moreButtonProps} />
    </>
  )
}
