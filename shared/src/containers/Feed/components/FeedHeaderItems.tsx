// Buttons addons contribute to the Activity tab's header (activityFeed.headerItem slot,
// @ynput/ayon-addon), drawn like the header's search button. AddonButton does what the item asks
// on click, or renders the addon's own component.
import { useMemo } from 'react'
import styled from 'styled-components'
import { useContributions } from '@ynput/ayon-addon'
import { Button } from '@ynput/ayon-react-components'
import type { IconType } from '@ynput/ayon-react-components'
import { AddonButton } from '@shared/components/AddonLayout/AddonButton'
import type { QueryFilter } from '@shared/api'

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
  const { contributions } = useContributions('activityFeed.headerItem')
  const items = useMemo(
    () =>
      contributions
        .filter((item) => !item.entityTypes?.length || item.entityTypes.includes(entityType))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [contributions, entityType],
  )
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
      filter,
      entityListId,
    }),
    [projectName, entityType, entities, filter, entityListId],
  )

  return (
    <>
      {items.map((item) => (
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
    </>
  )
}
