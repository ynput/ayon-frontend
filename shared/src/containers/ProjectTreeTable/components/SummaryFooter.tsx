import { ReactNode } from 'react'
import clsx from 'clsx'
import { Button, Icon } from '@ynput/ayon-react-components'
import { copyToClipboard } from '@shared/util'
import { ROW_SELECTION_COLUMN_ID } from '../constants'
import * as Styled from './SummaryFooter.styled'

export interface SummaryFooterState {
  // cell content, provided by the powerpack summaries remote
  renderCellContent?: (columnId: string) => ReactNode
  // full-cell skeleton while the summaries remote module itself is still loading
  isLoading?: boolean
  // stats still loading but the module is ready — keep cells clickable and show
  // a click-through shimmer over the (as yet empty) values
  statsLoading?: boolean
  // error fetching stats
  error?: any
}

interface SummaryFooterContentProps extends SummaryFooterState {
  columnId: string
  // a column without data, e.g. the row selection
  isUtility?: boolean
}

/** What is inside a cell of a table's summary footer: the summary, or its loading and error state */
export const SummaryFooterContent = ({
  columnId,
  isUtility,
  renderCellContent,
  isLoading,
  statsLoading,
  error,
}: SummaryFooterContentProps) => {
  if (isLoading) {
    return (
      <Styled.CellSkeleton
        className={clsx('loading', 'shimmer-dark', {
          selection: columnId === ROW_SELECTION_COLUMN_ID,
        })}
      />
    )
  }

  if (error) {
    if (columnId !== 'name') return null
    const errorMessage =
      error instanceof Error ? error.message : typeof error === 'string' ? error : ''
    return (
      <Styled.CellContent style={{ color: 'var(--md-sys-color-error)' }}>
        Error loading stats
        <Icon
          icon="info"
          style={{ fontSize: 16, cursor: 'help' }}
          data-tooltip={errorMessage}
          data-tooltip-as="markdown"
        />
        <Button
          icon="content_copy"
          data-tooltip="Copy error message"
          onClick={() => copyToClipboard(errorMessage)}
          iconProps={{ style: { fontSize: 16 } }}
          style={{ padding: 2 }}
          variant="text"
        />
      </Styled.CellContent>
    )
  }

  if (isUtility) return null
  return (
    <>
      {renderCellContent?.(columnId)}
      {statsLoading && <Styled.CellSkeletonOverlay className={clsx('loading', 'shimmer-dark')} />}
    </>
  )
}
