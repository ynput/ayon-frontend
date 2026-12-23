import styled from 'styled-components'
import { SimpleTableCellTemplate } from '@shared/containers/SimpleTable'

// the name takes the width it needs, the rest of the row goes to the username and the teams
// && wins over the cell's own styles in any order of the stylesheets
export const UserCell = styled(SimpleTableCellTemplate)`
  && .text {
    width: auto;
    flex: 0 1 auto;
  }

  && .spacer {
    display: none;
  }
`

export const Details = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-large);
  flex: 1;
  min-width: 0;
  padding: 0 4px;

  .username {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--md-sys-color-outline);
  }

  .missing.icon {
    font-size: 18px;
    color: var(--md-sys-color-warning);
  }
`

export const Teams = styled.div`
  flex: 1;
  min-width: 0;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const Team = styled.span`
  &:not(:first-child) {
    margin-left: var(--base-gap-large);
  }

  .team {
    color: var(--md-sys-color-outline);
  }

  &.selected .team {
    color: var(--md-sys-color-on-surface);
  }

  &.leader .team {
    color: var(--md-sys-color-tertiary);
  }

  &.leader:not(.selected) .team {
    opacity: 0.7;
  }

  .roles {
    color: var(--md-sys-color-outline);
  }
`
