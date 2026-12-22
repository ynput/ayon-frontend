import styled from 'styled-components'

// a track around the buttons, like the theme switcher in the user menu
export const Options = styled.div`
  display: flex;
  width: fit-content;
  gap: 2px;
  padding: 2px;
  border-radius: var(--border-radius-l);
  background-color: var(--md-sys-color-surface-container);

  button {
    padding: 4px 12px;
  }
`
