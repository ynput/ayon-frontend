import type { ReactNode } from 'react'
import styled from 'styled-components'
import type { RowData, Table } from '@tanstack/react-table'
import { Icon } from '@ynput/ayon-react-components'
import {
  CellContent,
  Footer,
  FooterCell,
  FooterRowEl,
} from '../ProjectTreeTable/components/SummaryFooter.styled'
import {
  SummaryFooterContent,
  type SummaryFooterState,
} from '../ProjectTreeTable/components/SummaryFooter'

// the row goes on past the last column
const FooterRow = styled(FooterRowEl)`
  background-color: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 1px 0 0 var(--md-sys-color-surface-container);
`

const MessageCell = styled(FooterCell)`
  flex: 1;
`

// stays in view when the table scrolls sideways
const Message = styled(CellContent)`
  position: sticky;
  left: 0;
  width: max-content;
`

export interface ListTableFooterState extends SummaryFooterState {
  // shown instead of the cells, e.g. why there are no summaries
  message?: ReactNode
}

interface ListTableFooterProps<TData extends RowData> extends ListTableFooterState {
  table: Table<TData>
}

export const ListTableFooter = <TData extends RowData>({
  table,
  message,
  ...state
}: ListTableFooterProps<TData>) => (
  <Footer role="rowgroup">
    <FooterRow role="row">
      {message ? (
        <MessageCell role="gridcell">
          <Message>
            <Icon icon="info" />
            {message}
          </Message>
        </MessageCell>
      ) : (
        table.getVisibleLeafColumns().map(({ id }) => (
          <FooterCell
            key={id}
            role="gridcell"
            className={id}
            // a size container: summaries leave out their labels in a narrow column
            style={{ width: `calc(var(--col-${id}-size) * 1px)`, containerType: 'inline-size' }}
          >
            <SummaryFooterContent columnId={id} {...state} />
          </FooterCell>
        ))
      )}
    </FooterRow>
  </Footer>
)
