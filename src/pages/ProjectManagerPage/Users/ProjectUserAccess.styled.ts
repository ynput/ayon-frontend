import { Button } from '@ynput/ayon-react-components'
import styled from 'styled-components'

// sits on top of the panel below it, so it reads as that panel's title
export const StyledHeader = styled.p`
  font-size: 14px;
  line-height: 24px;
  font-weight: 600;
  margin: 0;
  padding: 4px 8px;
  background-color: var(--panel-background);
  border-radius: var(--border-radius-m) var(--border-radius-m) 0 0;

  /* one panel with its title: no rounded corners between the two */
  & + * {
    border-top-left-radius: 0;
    border-top-right-radius: 0;
  }
`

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
  /* out of the layout until the row is hovered, so the name has the whole cell */
  button {
    display: none;
    .shortcut {
      font-size: 11px;
      line-height: 16px;
      font-weight: 700;
      padding: 1px 4px;
      vertical-align: middle;
      background-color: var(--md-sys-color-primary-container);
      border-radius: var(--border-radius-m);
    }
  }
  tr:hover & button {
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
`
export const CompactPlaceholder = styled.div`
  height: 100%;
  p {
    margin: 0;
    padding: var(--padding-m);
    color: var(--md-ref-palette-neutral-variant60);
  }
`

export const AccessGroupsWrapper = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1 0 auto;
  gap: var(--base-gap-small);
  padding: 0 4px 4px;
  background-color: var(--panel-background);
  border-radius: var(--border-radius-m);
`
export const ProjectUserAccessUserListWrapper = styled.div`
  position: relative;
  height: 100%;
  overflow: hidden;
  background: var(--md-sys-color-surface-container-low);
  border-radius: 4px;
`
