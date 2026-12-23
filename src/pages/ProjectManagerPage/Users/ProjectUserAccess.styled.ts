import { Button } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import { Container } from '@shared/containers/SimpleTable'

export const DataColumn = styled.div`
  display: flex;
  width: 100%;
  height: 24px;
  align-items: center;
  gap: var(--base-gap-large);
  .name {
    flex-grow: 1;
  }
  .name,
  .access-groups {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .partial-match {
    color: var(--md-ref-palette-neutral-variant60);
  }
  button {
    display: none;
  }
  tr:hover & button {
    display: flex;
  }
`

// out of the layout until the row is hovered, so the name has the whole row
export const RowActions = styled.div`
  display: none;
  gap: var(--base-gap-small);
  tr:hover & {
    display: flex;
  }
`

export const ActionButton = styled(Button)`
  padding: 0;
  &.hasIcon {
    padding: 2px 4px;
  }
  .icon {
    height: 20px;
    width: 20px;
  }
  .shortcut {
    font-size: 11px;
    line-height: 16px;
    font-weight: 700;
    padding: 1px 4px;
    vertical-align: middle;
    background-color: var(--md-sys-color-primary-container);
    border-radius: var(--border-radius-m);
  }
`
export const CompactPlaceholder = styled.div`
  height: 100%;
  p {
    margin: 0;
    padding: var(--padding-m);
    color: var(--md-ref-palette-neutral-variant60);
  }
`

// grows with its groups: the pane around it scrolls
export const AccessGroupsPanel = styled(Container)`
  height: auto;
  flex: 1 0 auto;
`

export const AccessGroupsWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
  padding: var(--padding-s);
`
