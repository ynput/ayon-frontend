import { useContext } from 'react'
import { Icon } from '@ynput/ayon-react-components'
import { RowDragContext } from './RowDragContextInstance'
import * as Styled from './ListTable.styled'

/** Drags the row it is in, for tables with onReorderRows */
export const RowDragHandle = ({ disabled, tooltip }: { disabled?: boolean; tooltip?: string }) => {
  const drag = useContext(RowDragContext)

  return (
    <Styled.DragHandle
      type="button"
      className="row-drag-handle"
      {...(disabled ? {} : { ...drag?.attributes, ...drag?.listeners })}
      ref={drag?.setActivatorNodeRef}
      aria-label="Reorder"
      aria-disabled={disabled || undefined}
      data-tooltip={tooltip}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Icon icon="drag_indicator" />
    </Styled.DragHandle>
  )
}
