import styled, { css, keyframes } from 'styled-components'
import {
  COLUMNS_UNDER_SLOT_ATTRIBUTE,
  ROW_HIGHLIGHT_MS,
  ROW_SELECTION_COLUMN_WIDTH,
} from './constants'

// Create shadow mixins to make combinations work properly
const topShadow = `inset 0 1px 0 0 var(--md-sys-color-primary)`
const rightShadow = `inset -1px 0 0 0 var(--md-sys-color-primary)`
const bottomShadow = `inset 0 -1px 0 0 var(--md-sys-color-primary)`
const leftShadow = `inset 1px 0 0 0 var(--md-sys-color-primary)`

const getDefaultShadow = (isLastPinned: boolean) => {
  const defaultShadow = `inset 1px -1px 0 0 var(--md-sys-color-surface-container)`
  const defaultShadowLastPinned = `inset -2px -1px 0 0 var(--md-sys-color-surface-container), inset 1px 0 0 0 var(--md-sys-color-surface-container)`
  return isLastPinned ? defaultShadowLastPinned : defaultShadow
}

// Use the known string literal for DRAG_HANDLE_COLUMN_ID to avoid import complexities here
const DRAG_HANDLE_CLASS = 'drag-handle'

const rowHighlight = keyframes`
  0%, 80% { opacity: 1; }
  100% { opacity: 0; }
`

export const TR = styled.tr`
  display: flex;
  position: absolute;
  width: 100%;

  /* a tint over the whole row, pinned cells included, that fades out at the end. Green, not the
     blue of the selection, as a new row is usually selected too */
  &.highlighted::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 100;
    pointer-events: none;
    opacity: 0;
    background-color: color-mix(in srgb, var(--md-sys-color-tertiary) 22%, transparent);
    box-shadow: inset 0 0 0 1px var(--md-sys-color-tertiary);
    animation: ${rowHighlight} ${ROW_HIGHLIGHT_MS}ms ease-in var(--highlight-offset, 0ms);
  }

  &:hover {
    // When the row (TR) is hovered...

    // Target the button inside the drag handle cell to make it visible at 50% opacity.
    // This uses a more specific selector by including 'td' to ensure it correctly targets the cell.
    td.${DRAG_HANDLE_CLASS} button {
      opacity: 0.5;
      visibility: visible;
    }

    // When the row (TR) is hovered AND the button inside drag handle cell is also hovered...
    // Make the button 100% opacity. This selector is more specific and will override the above.
    td.${DRAG_HANDLE_CLASS} button:hover {
      opacity: 1;
    }

    /* row selection hover */
    td:not(.selected) {
      background-color: var(--color-table-row-hover);
    }

    /* a selected row stays selected under the pointer, one step stronger */
    td.selected-row:not(.selected) {
      background-color: var(--color-table-selected-row-hover);
    }

    td .expand.edit-trigger {
      opacity: 1;
    }
  }

  &.group-row {
    td {
      /* group headers do not have vertical grid lines */
      box-shadow: inset 0px -1px 0 0 var(--md-sys-color-surface-container);
    }
  }
`

export const TableCellContent = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  height: 100%;
  width: 100%;
  padding: 0px 8px;
  overflow: hidden;
  border-radius: var(--border-radius-m);
  user-select: none;
  padding-right: 0;

  /* header cells have content-driven height, so size containment would collapse them */
  &:not(.header) {
    container-type: size;
    container-name: cell;
  }

  &.bold {
    font-weight: 600;
  }

  &.loading {
    margin: 0px 5px;
    padding: 0 !important;
    width: calc(100% - 10px);
    height: calc(100% - 6px);
    margin-top: 3px;
  }

  &:focus-visible {
    outline: none;
  }

  .resizing & {
    cursor: col-resize !important;
  }
`

export const ResizedHandler = styled.div`
  position: absolute;
  right: -1px;
  top: 0;
  bottom: 0;
  width: 6px;
  cursor: col-resize !important;
  background-color: var(--md-sys-color-surface-container-high);

  opacity: 0;

  &.resizing {
    background-color: var(--md-sys-color-primary);
    opacity: 1;
    cursor: col-resize !important;
  }
`

export const ColumnHeader = styled.tr`
  background-color: var(--md-sys-color-surface-container-low);
`

export const HeaderLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
`

// while header columns are scrolled under the add column slot, a soft shadow on its left edge shows
// that the cut off column continues; a gradient beside the cell rather than a blurred box-shadow,
// which would bleed into the rows below
export const trailingSlotShadow = css`
  --trailing-slot-shadow: 28%;
  [data-theme='light'] & {
    --trailing-slot-shadow: 12%;
  }

  [${COLUMNS_UNDER_SLOT_ATTRIBUTE}] &::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    right: 100%;
    width: 10px;
    pointer-events: none;
    background: linear-gradient(
      to left,
      color-mix(in srgb, var(--md-sys-color-shadow) var(--trailing-slot-shadow), transparent),
      transparent
    );
  }
`

// the header is the colour of the body's cell lines, so its column separators use the outline colour
const headerSeparator = `inset 1px 0 1px 0 var(--md-sys-color-outline-variant)`

// pinned to the right edge so the button stays in view on wide tables; at full scroll it sits
// in its own space after the last column. Only the header row is covered: body and footer rows
// end with a plain TrailingCell of the same width, so every row is as wide as the header.
// Above left pinned cells (z-index 100) for narrow tables.
export const AddColumnSlot = styled.th`
  position: sticky;
  right: 0;
  z-index: 101;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background-color: var(--color-table-header);
  box-shadow: ${headerSeparator};
  ${trailingSlotShadow}
`

// takes the row's background (TR hover rules apply to it as to any td)
export const TrailingCell = styled.td`
  flex-shrink: 0;
  padding: 0 !important;
  background-color: var(--color-table-row);
  box-shadow: inset 1px -1px 0 0 var(--md-sys-color-surface-container);

  &.expandable,
  &.group-header {
    background-color: var(--color-table-row-high);
  }

  &.selected-row {
    background-color: var(--color-table-selected-row);
  }
`

export const HeaderCell = styled.th`
  position: relative;
  background-color: var(--color-table-header);
  box-shadow: ${headerSeparator};
  display: flex;
  align-items: center;
  min-height: fit-content;
  white-space: nowrap;

  &:hover {
    background-color: var(--color-table-header-hover);
    .resize-handle {
      opacity: 1;
    }

    .actions {
      display: flex !important;
      background-color: var(--color-table-header-hover);
    }

    .actions .sort-button,
    .actions .header-menu {
      display: flex !important;
    }
  }

  /* Hide action buttons when resizing */
  &.resizing {
    .actions {
      display: none !important;
    }
    cursor: col-resize !important;

    * {
      cursor: col-resize !important;
    }
  }

  /* a task column: the task type's colour as a top line and a faint tint */
  &.task-column {
    --task-column-tint: linear-gradient(
      color-mix(in srgb, var(--task-type-color) 14%, transparent),
      color-mix(in srgb, var(--task-type-color) 14%, transparent)
    );
    background-image: var(--task-column-tint);
    box-shadow: ${headerSeparator}, inset 0 2px 0 var(--task-type-color);

    /* the action buttons cover the title with a solid header colour: tint them too */
    .actions {
      background-image: var(--task-column-tint);
    }
  }

  /* the pin icon stays visible, keep the title out from under it */
  &.pinned .header {
    padding-right: 32px;
  }

  /* Styling for the last pinned left column */
  &.last-pinned-left {
    box-shadow: ${headerSeparator}, inset -2px 0 0 0 var(--md-sys-color-outline-variant);
  }

  /* special styles for the left selection column */
  &.__row_selection__ {
    min-width: unset;
    width: ${ROW_SELECTION_COLUMN_WIDTH}px !important;

    .actions {
      display: none;
    }
  }
  &.draggable {
    cursor: grab;
    &:active {
      cursor: grabbing;
    }
  }
`

// position of a column in a multi-key sort, shown next to its sort button
export const SortIndex = styled.span`
  margin-left: -2px;
  font-size: 11px;
  line-height: 1;
  color: var(--md-sys-color-outline);
  user-select: none;
`

export const HeaderButtons = styled.div<{ $isOpen: boolean }>`
  display: none;

  ${({ $isOpen }) =>
    $isOpen &&
    `
    display: flex !important;
  `}

  gap: var(--base-gap-small);
  align-items: center;

  position: absolute;
  z-index: 10;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  background-color: var(--color-table-header);
  padding-left: 4px;

  .resizing & {
    cursor: col-resize !important;
  }

  &:has(.sort-button.visible),
  &:has(.sort-button.selected),
  &:has(.pin-button.visible),
  &:has(.pin-button.selected) {
    display: flex !important;
  }

  .sort-button {
    display: none !important;
  }

  .sort-button.visible,
  .sort-button.selected {
    display: flex !important;
  }

  .pin-button.visible,
  .pin-button.selected {
    display: flex !important;
  }
  .pin-button {
    font-variation-settings: 'FILL' 1;
  }

  .header-menu {
    display: none;
  }

  ${({ $isOpen }) =>
    $isOpen &&
    `
    .header-menu {
      display: flex !important;
    }
  `}

  .header-menu.open,
  .header-menu.active {
    display: flex !important;
  }

  .resizing & {
    .sort-button,
    .pin-button,
    .header-menu {
      display: none !important;
    }
  }
`

type TableCellProps = {
  $isLastPinned?: boolean
}

export const TD = styled.td<TableCellProps>`
  position: relative;
  box-shadow: ${getDefaultShadow(false)};
  background-color: var(--color-table-row);

  &.${DRAG_HANDLE_CLASS} {
    // Styles for the button inside the drag handle cell
    button {
      opacity: 0; // Default: hidden
      visibility: hidden;
      transition: opacity 0.2s ease, visibility 0.2s ease;
      // Base appearance styles (cursor, border, background, etc.)
      // are primarily handled by inline styles in RowDragHandleCellContent.tsx.
      // Add any necessary overrides or defaults here if needed.
      // For example, ensuring the button itself doesn't interfere with cell styling:
      background: transparent;
      border: none;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
    }
  }

  /* rows that group others are a step off the rows: hierarchy parents, products with versions and group-by
     headers alike */
  &.expandable,
  &.group-header {
    background-color: var(--color-table-row-high);
  }

  &.selected-row {
    background-color: var(--color-table-selected-row);
  }

  /* dropdown chevrons show on the hovered row (see TR), the selection and the cell being edited
     instead of on every row; opacity keeps the cell layout the same */
  .expand.edit-trigger {
    opacity: 0;
  }

  &.selected,
  &.focused,
  &.selected-row,
  &.editing {
    .expand.edit-trigger {
      opacity: 1;
    }
  }

  @media (hover: none) {
    .expand.edit-trigger {
      opacity: 1;
    }
  }

  /* show hover effect only if direct child div does NOT have .readonly and is not selected */
  &:not(:has(> div.readonly)) {
    cursor: pointer;
    &:hover {
      background-color: var(--color-table-hover);
    }

    &.selected-row:not(.selected):hover {
      background-color: var(--color-table-selected-row-cell-hover);
    }

    &.selected {
      background-color: var(--color-table-selected);
    }
  }

  &.selected {
    background-color: var(--color-table-selected);
    position: relative;
    z-index: 1;
  }

  /* remove default focus style */
  &:focus-visible {
    outline: none;
  }

  /* Styling for the last pinned left column */
  /* extra border on the right */
  &.last-pinned-left {
    box-shadow: inset 1px -1px 0 0 var(--md-sys-color-surface-container),
      inset -2px 0 0 0 var(--md-sys-color-surface-container);
  }

  /* Shadow combinations - single side */
  &.shadow-top:not(.shadow-right):not(.shadow-bottom):not(.shadow-left) {
    box-shadow: ${topShadow}, ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-right:not(.shadow-top):not(.shadow-bottom):not(.shadow-left) {
    box-shadow: ${rightShadow}, ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-bottom:not(.shadow-top):not(.shadow-right):not(.shadow-left) {
    box-shadow: ${bottomShadow}, ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-left:not(.shadow-top):not(.shadow-right):not(.shadow-bottom) {
    box-shadow: ${leftShadow}, ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  /* Two sides */
  &.shadow-top.shadow-right:not(.shadow-bottom):not(.shadow-left) {
    box-shadow: ${topShadow}, ${rightShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-top.shadow-bottom:not(.shadow-right):not(.shadow-left) {
    box-shadow: ${topShadow}, ${bottomShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-top.shadow-left:not(.shadow-right):not(.shadow-bottom) {
    box-shadow: ${topShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-right.shadow-bottom:not(.shadow-top):not(.shadow-left) {
    box-shadow: ${rightShadow}, ${bottomShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-right.shadow-left:not(.shadow-top):not(.shadow-bottom) {
    box-shadow: ${rightShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-bottom.shadow-left:not(.shadow-top):not(.shadow-right) {
    box-shadow: ${bottomShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  /* Three sides */
  &.shadow-top.shadow-right.shadow-bottom:not(.shadow-left) {
    box-shadow: ${topShadow}, ${rightShadow}, ${bottomShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-top.shadow-right.shadow-left:not(.shadow-bottom) {
    box-shadow: ${topShadow}, ${rightShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-top.shadow-bottom.shadow-left:not(.shadow-right) {
    box-shadow: ${topShadow}, ${bottomShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  &.shadow-right.shadow-bottom.shadow-left:not(.shadow-top) {
    box-shadow: ${rightShadow}, ${bottomShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  /* All four sides */
  &.shadow-top.shadow-right.shadow-bottom.shadow-left {
    box-shadow: ${topShadow}, ${rightShadow}, ${bottomShadow}, ${leftShadow},
      ${({ $isLastPinned }) => getDefaultShadow($isLastPinned || false)};
  }

  /* Focus styling */
  &.focused {
    position: relative;
    z-index: 2;
  }

  /* Use pseudo-element for focused outline to avoid box-shadow conflicts */
  &.focused::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    border: 2px solid var(--md-sys-color-primary);
    pointer-events: none;
  }

  /* read only fields are dimmed down for bg and border; a fully read-only table keeps the normal focus */
  &:has(> div.readonly):not(.table-readonly) {
    &:not(.multiple-selected) {
      &.focused {
        background-color: var(--color-table-readonly-focused);
        &::after {
          border-color: var(--color-table-readonly-focused);
        }
      }
    }

    /* when focused is readonly and multiple-selected */
    &.multiple-selected {
      &.focused::after {
        display: none;
      }
    }
  }

  /* if there is no cell widget element (no children) then the cell should not be selectable at all */
  &:not(:has(> div)) {
    /* pointer-events: none; */
    cursor: default;
  }

  &.editing {
    z-index: 10 !important;
    /* light border around the outside */
    &::before {
      content: '';
      position: absolute;
      inset: 2px;
      border: 2px solid var(--md-sys-color-surface-container-low);
    }
  }

  /* special styles for selection bar cells */
  &.__row_selection__ {
    width: ${ROW_SELECTION_COLUMN_WIDTH}px !important;
    min-width: unset;
    cursor: pointer;

    &.selected {
      background-color: var(--md-sys-color-primary-container) !important;
      box-shadow: none !important;
    }
  }
`

export const ColumnDividers = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;

  div {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background-color: var(--md-sys-color-surface-container);
  }
`

export const TableHeader = styled.thead`
  display: grid !important;
  position: sticky;
  top: 0;
  min-height: var(--size-header);
  z-index: 10;
  background-color: var(--color-table-header);

  .resizing & {
    cursor: col-resize !important;
  }
`

export const TableWrapper = styled.div`
  overflow: hidden;
  position: absolute;
  inset: 0;
  border-radius: var(--border-radius-m);

  background-color: var(--md-sys-color-surface-container-low);
`

export const TableContainer = styled.div`
  position: relative;
  display: flex;

  height: 100%;
  width: 100%;
  overflow: auto;
  padding: 4px;
  padding-top: 0;

  &.isLoading {
    overflow: hidden;
  }

  /* Hide all header buttons when any column is being resized */
  &.resizing {
    .actions {
      display: none !important;
    }
  }

  table {
    height: fit-content;
    width: 100%;
    display: grid;
  }

  thead {
    display: none;
  }

  tbody {
    position: relative;
    display: grid;
  }

  td {
    height: 34px;
    padding: 1px 0px;
    width: 100%;
  }
`

export const LinkColumnHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  .label {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .icon {
    flex-shrink: 0;
    font-size: 18px;
    color: var(--md-sys-color-outline);
  }
`

export const AnimatedEmptyPlaceholder = styled.div`
  animation: fadeIn 20ms ease-in forwards;
  animation-delay: 300ms;
  opacity: 0;
  z-index: 100;

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }
`

export const SummaryPowerFeature = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  color: var(--md-sys-color-on-surface);
  white-space: nowrap;

  .icon {
    font-size: 18px;
    color: var(--md-sys-color-tertiary);
  }
`

export const SoftErrorBanner = styled.div`
  position: absolute;
  bottom: 60px; // to go above the footer stats
  left: 8px;
  right: 8px;
  z-index: 100;
  pointer-events: none;

  .message {
    pointer-events: auto;
    box-shadow: var(--md-sys-shadow-level-2);
    padding: var(--padding-s);
  }
`

// thicker edge binding a column to its neighbour, e.g. a compare view pair. Centred on the
// column boundary, so an end edge and the next group's start edge overlap into one line.
export const GroupEdge = styled.span`
  position: absolute;
  top: 0;
  bottom: 0;
  width: 3px;
  background-color: color-mix(in srgb, var(--md-sys-color-outline) 45%, transparent);
  pointer-events: none;
  z-index: 3;

  &.start {
    left: -2px;
  }
  &.end {
    right: -1px;
  }
`
