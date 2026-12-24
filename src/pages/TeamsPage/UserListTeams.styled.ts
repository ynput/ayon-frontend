import styled from 'styled-components'

export const Username = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  min-width: 0;

  .missing.icon {
    flex-shrink: 0;
    font-size: 18px;
    color: var(--md-sys-color-warning);
  }
`

// a user's teams or roles: the ones of the selected teams stand out
export const Names = styled.span`
  .name {
    color: var(--md-sys-color-outline);
  }

  .name.selected {
    color: inherit;
  }

  .name.leader {
    color: var(--md-sys-color-tertiary);
  }

  .name.leader:not(.selected) {
    opacity: 0.7;
  }
`
