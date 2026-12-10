import styled from 'styled-components'
import { Button } from '@ynput/ayon-react-components'

// the slot of the advanced filter's chip (search-bar-slot--advanced-filter)
export const ADVANCED_FILTER_SLOT = 'advanced-filter'

// No box of its own: what it holds sits in the search bar's row, at the right end, whatever the bar
// holds before it: the arrow and the advanced filter's chip (order 1), then the filter button
// (order 2). The first of them that shows takes the free space before it, so they stay together.
export const SlotContent = styled.span`
  display: contents;

  & > * {
    order: 1;
    flex-shrink: 0;
  }
  .search-bar-slot--${ADVANCED_FILTER_SLOT} > & > :first-child {
    margin-left: auto;
  }
`

// the size of the search bar's chips
export const Chip = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 2px 0 6px;
  flex-shrink: 0;
  white-space: nowrap;
  user-select: none;

  border-radius: 4px;
  color: var(--md-sys-color-on-surface);
  background-color: var(--md-sys-color-surface-container-high);

  .icon {
    font-size: 16px;
  }

  /* the same badge as on the editor's chip */
  .count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    background-color: var(--md-sys-color-primary);
    color: var(--md-sys-color-on-primary);
  }

  .remove {
    padding: 1px;
  }
`

// before the advanced filter's chip: moves the filters before it into it
export const MoveButton = styled(Button)`
  padding: 2px 4px;
  gap: 0;

  .icon {
    font-size: 18px;
  }
`

// the last item inside the search bar, at its right end whatever the bar holds
export const BarButton = styled(Button)`
  /* && for the specificity over SlotContent: after the chip whatever the order of the slots */
  && {
    order: 2;
    margin-left: auto;
  }
  /* with the chip (or the arrow) showing, they take the free space */
  .search-bar:has(.search-bar-slot--${ADVANCED_FILTER_SLOT} button) && {
    margin-left: 0;
  }
  flex-shrink: 0;
  gap: 0;
  padding: 2px 4px;

  .bolt {
    font-size: 14px;
  }
`
