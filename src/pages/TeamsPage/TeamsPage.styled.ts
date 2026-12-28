import { Section } from '@ynput/ayon-react-components'
import styled from 'styled-components'

// the member and team settings, never wider than their pane: the inputs give way to their buttons
export const Settings = styled(Section)`
  align-items: start;
  min-width: 0;

  input {
    min-width: 0;
  }
`
