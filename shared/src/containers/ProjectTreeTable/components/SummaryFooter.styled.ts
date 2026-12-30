import styled from 'styled-components'
import { ROW_SELECTION_COLUMN_WIDTH } from '../constants'

export const SUMMARY_FOOTER_HEIGHT = 34

export const Footer = styled.tfoot`
  display: grid !important;
  position: sticky;
  bottom: 0;
  z-index: 10;
  background-color: var(--md-sys-color-surface-container-lowest);
`

export const FooterRowEl = styled.tr`
  display: flex;
  background-color: var(--md-sys-color-surface-container-low);

  &.clickable {
    cursor: pointer;
  }
`

export const FooterCell = styled.td`
  position: relative;
  box-shadow: inset 1px 1px 0 0 var(--md-sys-color-surface-container);
  background-color: var(--md-sys-color-surface-container-lowest);
  display: flex;
  align-items: center;
  height: ${SUMMARY_FOOTER_HEIGHT}px !important;
  padding: 0 !important;
  overflow: visible;

  &.last-pinned-left {
    box-shadow: inset 1px 1px 0 0 var(--md-sys-color-surface-container),
      inset -2px 0 0 0 var(--md-sys-color-surface-container);
  }

  /* the main summary ("160 folders | 265 tasks | 1 selected") can be wider than the name
     column: let it run over the next cells instead of cutting it off */
  &.name {
    > button {
      flex-shrink: 0;
      overflow: visible;
      width: max-content;
      min-width: 100%;
      background-color: var(--md-sys-color-surface-container-lowest);
    }
  }

  /* match the special fixed widths used by header/body cells */
  &.__row_selection__ {
    width: ${ROW_SELECTION_COLUMN_WIDTH}px !important;
    min-width: unset;
  }
  &.drag-handle {
    width: 24px !important;
    min-width: unset;
  }
`

export const CellContent = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  width: 100%;
  height: 100%;
  padding: 0 8px;
  overflow: hidden;
  white-space: nowrap;
  font-size: 14px;
  color: var(--md-sys-color-on-surface-variant);

  .label {
    color: var(--md-sys-color-outline);
  }
  .value {
    font-weight: 600;
    color: var(--md-sys-color-on-surface);
  }
`

// Shimmer placeholder shown per cell while the footer stats are loading.
// Reuses the global `.loading.shimmer-dark` effect (loadingShimmer.scss) used
// by the table header/body.
export const CellSkeleton = styled.div`
  width: calc(100% - 1px);
  height: calc(100% - 3px);
  margin-left: 1px;

  &.selection {
    width: calc(100% - 3px);
    margin-left: 1px;
  }
`

// Same shimmer, laid over the still-rendered (and still-clickable) cell content
// while only the stats are loading. pointer-events: none lets clicks fall
// through to the summary control underneath, so the footer never goes dead.
export const CellSkeletonOverlay = styled(CellSkeleton)`
  position: absolute;
  inset: 1px 0 2px 1px;
  width: auto;
  height: auto;
  margin: 0;
  pointer-events: none;
`
