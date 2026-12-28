import styled from 'styled-components'

export const Loading = styled.div`
  padding: 12px;
  white-space: pre-wrap;
  overflow: hidden;

  &.empty {
    font-style: italic;
    color: var(--md-sys-color-outline);
  }
`
