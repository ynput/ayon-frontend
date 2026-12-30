import { FC } from 'react'
import styled from 'styled-components'
import { Table } from '@tanstack/react-table'
import type { Virtualizer } from '@tanstack/react-virtual'
import clsx from 'clsx'

import type { TableRow } from '../types/table'
import {
  ADD_COLUMN_BUTTON_SPACE,
  DRAG_HANDLE_COLUMN_ID,
  ROW_SELECTION_COLUMN_ID,
} from '../constants'
import { getCommonPinningStyles, getColumnWidth } from '../utils/pinningUtils'
import { Footer, FooterCell, FooterRowEl } from './SummaryFooter.styled'
import { SummaryFooterContent, type SummaryFooterState } from './SummaryFooter'

// the space of the header's add column slot, like the body rows' trailing cell
const FooterTrailingCell = styled.td`
  flex-shrink: 0;
  height: 34px !important;
  padding: 0 !important;
  background-color: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 1px 1px 0 0 var(--md-sys-color-surface-container);
`

export interface TableFooterRowProps extends SummaryFooterState {
  columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>
  table: Table<TableRow>
  virtualPaddingLeft: number | undefined
  virtualPaddingRight: number | undefined
  // when set, the whole row is clickable (used for the locked/upsell state)
  onClick?: () => void
}

// Structural summary footer: the host owns the row, cell borders, widths and
// pinning; the powerpack remote only renders what's inside each cell.
export const TableFooterRow: FC<TableFooterRowProps> = ({
  columnVirtualizer,
  table,
  virtualPaddingLeft,
  virtualPaddingRight,
  renderCellContent,
  onClick,
  isLoading,
  statsLoading,
  error,
}) => {
  const visibleColumns = [
    ...table.getLeftVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getRightVisibleLeafColumns(),
  ]
  const virtualColumns = columnVirtualizer.getVirtualItems()

  return (
    <Footer>
      <FooterRowEl
        className={clsx({ clickable: !!onClick })}
        onClick={onClick}
        data-tooltip={onClick ? 'Power feature' : undefined}
      >
        {virtualPaddingLeft ? <td style={{ display: 'flex', width: virtualPaddingLeft }} /> : null}
        {virtualColumns.map((vc) => {
          const column = visibleColumns[vc.index]
          if (!column) return null
          const isUtility =
            column.id === DRAG_HANDLE_COLUMN_ID || column.id === ROW_SELECTION_COLUMN_ID
          const isLastPinnedLeft = column.getIsPinned() === 'left' && column.getIsLastColumn('left')
          return (
            <FooterCell
              key={column.id}
              className={clsx(column.id, { 'last-pinned-left': isLastPinnedLeft })}
              style={{
                ...getCommonPinningStyles(column),
                width: getColumnWidth(column.id),
                // above the next cells, which the summary may run over
                ...(column.id === 'name' && !column.getIsPinned() && { zIndex: 1 }),
              }}
            >
              <SummaryFooterContent
                columnId={column.id}
                isUtility={isUtility}
                renderCellContent={renderCellContent}
                isLoading={isLoading}
                statsLoading={statsLoading}
                error={error}
              />
            </FooterCell>
          )
        })}
        {virtualPaddingRight ? (
          <td style={{ display: 'flex', width: virtualPaddingRight }} />
        ) : null}
        <FooterTrailingCell aria-hidden style={{ width: ADD_COLUMN_BUTTON_SPACE }} />
      </FooterRowEl>
    </Footer>
  )
}
