import styled from 'styled-components'
import type { RowData, Table } from '@tanstack/react-table'
import {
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

interface ListTableFooterProps<TData extends RowData> extends SummaryFooterState {
  table: Table<TData>
}

export const ListTableFooter = <TData extends RowData>({
  table,
  ...state
}: ListTableFooterProps<TData>) => (
  <Footer role="rowgroup">
    <FooterRow role="row">
      {table.getVisibleLeafColumns().map(({ id }) => (
        <FooterCell
          key={id}
          role="gridcell"
          className={id}
          // a size container: summaries leave out their labels in a narrow column
          style={{ width: `calc(var(--col-${id}-size) * 1px)`, containerType: 'inline-size' }}
        >
          <SummaryFooterContent columnId={id} {...state} />
        </FooterCell>
      ))}
    </FooterRow>
  </Footer>
)
