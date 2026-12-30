import React, { FC } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import ColumnItem from './ColumnItem'
import styled from 'styled-components'
import { SettingsPanelItem } from '../SettingsPanel'

interface SortableColumnItemProps {
  id: string
  column: SettingsPanelItem
  isPinned: boolean
  isHidden: boolean
  isHighlighted?: boolean
  isDisabled?: boolean
  onTogglePinning?: (columnId: string) => void
  onToggleVisibility: (columnId: string) => void
  onPaintStart?: (columnId: string) => void
  onPaintEnter?: (columnId: string, pressed: boolean) => void
  onDragStart?: (event: React.PointerEvent) => void
}

const SortableColumnItem: FC<SortableColumnItemProps> = ({
  id,
  column,
  isPinned,
  isHidden,
  isHighlighted,
  isDisabled,
  onTogglePinning,
  onToggleVisibility,
  onPaintStart,
  onPaintEnter,
  onDragStart,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <SortableItemWrapper
      ref={setNodeRef}
      style={style}
      className={isDragging ? 'dragging' : ''}
      id={`column-settings-${id}`}
    >
      <ColumnItem
        column={column}
        isPinned={isPinned}
        isHidden={isHidden}
        isHighlighted={isHighlighted}
        isDisabled={isDisabled}
        onTogglePinning={onTogglePinning}
        onToggleVisibility={onToggleVisibility}
        onPaintStart={onPaintStart}
        onPaintEnter={onPaintEnter}
        onDragStart={onDragStart}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </SortableItemWrapper>
  )
}

const SortableItemWrapper = styled.div`
  &.dragging {
    z-index: 1;
    opacity: 0;
  }
`

export default SortableColumnItem
