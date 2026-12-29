import React from 'react'
import { Icon } from '@ynput/ayon-react-components'
import { UserImage } from '@shared/components/UserImage/UserImage'
import * as Styled from './ListTable.styled'
import clsx from 'clsx'
import {
  defaultGroupLabel,
  isGroupDisplayValue,
  parseInternalGroupingColumnId,
} from './ListTableGroupRowHelpers'

// --- Group row component ---

interface GroupRowProps {
  groupColumnId: string
  groupValue: unknown
  count: number
  countLabel?: string
  depth: number
  isExpanded: boolean
  onToggle: () => void
  virtualStart: number
  rowIndex: number
  onContextMenu?: React.MouseEventHandler<HTMLTableRowElement>
}

export function GroupRow({
  groupColumnId,
  groupValue,
  count,
  countLabel,
  depth,
  isExpanded,
  onToggle,
  virtualStart,
  rowIndex,
  onContextMenu,
}: GroupRowProps) {
  const parsedColumnId = parseInternalGroupingColumnId(groupColumnId)
  const resolvedColumnId = parsedColumnId?.baseColumnId ?? groupColumnId
  const displayFromValue = isGroupDisplayValue(groupValue) ? groupValue : undefined
  const resolvedValue = displayFromValue?.value ?? groupValue
  const label = displayFromValue?.label ?? defaultGroupLabel(resolvedColumnId, resolvedValue)

  return (
    <Styled.TR
      role="row"
      aria-rowindex={rowIndex + 2}
      aria-expanded={isExpanded}
      style={{
        transform: `translateY(${virtualStart}px)`,
        paddingLeft: depth * 16,
      }}
      onClick={onToggle}
      onContextMenu={onContextMenu}
      className={clsx('group-row', { expanded: isExpanded })}
    >
      <Styled.GroupTD role="gridcell">
        <Styled.GroupRowContent>
          <Styled.Expander
            className="expander"
            icon={isExpanded ? 'expand_more' : 'chevron_right'}
            variant="text"
          />
          {displayFromValue?.user ? (
            <UserImage name={displayFromValue.user} size={18} />
          ) : displayFromValue?.icon ? (
            <Icon
              icon={displayFromValue.icon as any}
              style={{ color: displayFromValue.color }}
              filled
            />
          ) : displayFromValue?.color ? (
            <Styled.GroupColorDot style={{ backgroundColor: displayFromValue.color }} />
          ) : null}
          <span>{label}</span>
          <Styled.GroupCount>
            {count}
            {countLabel ? ` ${countLabel}` : ''}
          </Styled.GroupCount>
        </Styled.GroupRowContent>
      </Styled.GroupTD>
    </Styled.TR>
  )
}
