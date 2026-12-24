import React, { createContext, useContext } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { Icon } from '@ynput/ayon-react-components'
import { CSS } from '@dnd-kit/utilities'
import { ColumnDef, Row, RowData } from '@tanstack/react-table'
import clsx from 'clsx'
import * as Styled from './ListTable.styled'
import {
  CellWrapperRenderer,
  ListTableCellCallbacks,
  ListTableCellEditingState,
  RowCells,
} from './ListTableCell'
import {
  getListTableRowId,
  ListTableColumnAttributeData,
  ListTableDataTypeWidgets,
} from './ListTableWidgets'
import { GroupRow } from './ListTableGroupRow'
import { isCustomGroupRowValue } from './ListTableGroupRowHelpers'

const isPlaceholderRowValue = (value: unknown): value is { __listTablePlaceholder: true } =>
  !!value && typeof value === 'object' && '__listTablePlaceholder' in (value as object)

// --- Row drag handle ---

type RowDrag = Pick<
  ReturnType<typeof useSortable>,
  'attributes' | 'listeners' | 'setActivatorNodeRef'
>
const RowDragContext = createContext<RowDrag | null>(null)

/** Put in a cell to let the row be dragged by it (onReorderRows). Only the handle starts a drag,
 * so a click anywhere else on the row still selects it. */
export const ListTableRowDragHandle = () => {
  const drag = useContext(RowDragContext)
  // the drag overlay renders the cells outside a row: show the icon only
  if (!drag)
    return (
      <Styled.RowDragHandle aria-hidden>
        <Icon icon="drag_indicator" />
      </Styled.RowDragHandle>
    )
  return (
    <Styled.RowDragHandle
      ref={drag.setActivatorNodeRef}
      {...drag.attributes}
      {...drag.listeners}
      aria-label="Drag to reorder"
      data-tooltip="Drag to reorder"
    >
      <Icon icon="drag_indicator" />
    </Styled.RowDragHandle>
  )
}

// --- DraggableRow (regular data row) ---

interface DraggableRowProps<TData extends RowData> {
  tableId: string
  row: Row<TData>
  // not read here: the rows are memoized, and new columns can draw other cells for the same row
  columns: ColumnDef<TData, any>[]
  virtualRow: any
  isSelected: boolean
  rowIndex: number
  onRowClick: (rowId: string, rowIndex: number, e: React.MouseEvent) => void
  onRowDoubleClick?: (
    rowId: string,
    rowIndex: number,
    e: React.MouseEvent<HTMLTableRowElement>,
  ) => void
  onRowContextMenu?: (
    rowId: string,
    rowIndex: number,
    e: React.MouseEvent<HTMLTableRowElement>,
  ) => void
  cellWrapper?: CellWrapperRenderer<TData>
  columnAttributeData?: ListTableColumnAttributeData
  dataTypeWidgets?: ListTableDataTypeWidgets<TData>
  editingState: ListTableCellEditingState
  callbacks: ListTableCellCallbacks<TData>
  editable?: boolean
  isInactive?: boolean
  rowClassName?: string
}

function DraggableRowInner<TData extends RowData>({
  tableId,
  row,
  virtualRow,
  isSelected,
  rowIndex,
  onRowClick,
  onRowDoubleClick,
  onRowContextMenu,
  cellWrapper,
  columnAttributeData,
  dataTypeWidgets,
  editingState,
  callbacks,
  editable,
  isInactive,
  rowClassName,
}: DraggableRowProps<TData>) {
  const isGroupRow = isCustomGroupRowValue(row.original)
  const isPlaceholderRow = isPlaceholderRowValue(row.original)
  const {
    transform,
    transition,
    setNodeRef,
    isDragging,
    attributes,
    listeners,
    setActivatorNodeRef,
  } = useSortable({
    id: row.id,
    disabled: isGroupRow || isPlaceholderRow,
  })

  // Group rows get a different, simpler rendering
  if (isGroupRow) {
    const customGroupRow = row.original as { __groupColumnId: string; __groupValue: unknown }
    return (
      <GroupRow
        groupColumnId={customGroupRow.__groupColumnId}
        groupValue={customGroupRow.__groupValue}
        count={
          row.getLeafRows().filter((leafRow) => {
            const original = leafRow.original as any
            return (
              !isPlaceholderRowValue(original) &&
              !isCustomGroupRowValue(original) &&
              original?.entityType !== 'folder' &&
              original?.type !== 'folder'
            )
          }).length
        }
        depth={row.depth}
        isExpanded={row.getIsExpanded()}
        onToggle={row.getToggleExpandedHandler()}
        virtualStart={virtualRow.start}
        rowIndex={rowIndex}
        onContextMenu={onRowContextMenu ? (e) => onRowContextMenu(row.id, rowIndex, e) : undefined}
      />
    )
  }

  // placed with top, not a transform: dnd-kit measures sortable rows without their transform, so a
  // translateY placement puts every row at the top for it and drops land on the wrong row
  const dndTransform = transform ? CSS.Translate.toString(transform) : undefined

  return (
    <Styled.TR
      ref={setNodeRef}
      id={getListTableRowId(tableId, rowIndex)}
      role="row"
      aria-rowindex={rowIndex + 2}
      aria-selected={isPlaceholderRow ? undefined : isSelected}
      style={{
        top: virtualRow.start,
        transform: dndTransform,
        transition,
      }}
      tabIndex={-1}
      onClick={(e) => onRowClick(row.id, rowIndex, e)}
      onDoubleClick={onRowDoubleClick ? (e) => onRowDoubleClick(row.id, rowIndex, e) : undefined}
      onContextMenu={onRowContextMenu ? (e) => onRowContextMenu(row.id, rowIndex, e) : undefined}
      className={clsx('table-list-row', rowClassName, {
        dragging: isDragging,
        selected: isSelected,
        inactive: isInactive,
        'placeholder-row': isPlaceholderRow,
      })}
    >
      <RowDragContext.Provider value={{ attributes, listeners, setActivatorNodeRef }}>
        <RowCells
          row={row}
          cellWrapper={cellWrapper}
          columnAttributeData={columnAttributeData}
          dataTypeWidgets={dataTypeWidgets}
          editingState={editingState}
          callbacks={callbacks}
          editable={editable}
        />
      </RowDragContext.Provider>
    </Styled.TR>
  )
}

export const DraggableRow = React.memo(DraggableRowInner) as typeof DraggableRowInner
