import styled from 'styled-components'
import { theme } from '@ynput/ayon-react-components'
import { Header } from '@shared/containers/SimpleTable'

// the title row of a list pane (folders, tasks, workfiles), the same size as the slicer header on
// the other project pages
export const PanelTitle = styled(Header)`
  ${theme.labelLarge}
  flex: none;
  height: 37px;
  padding: 2px 6px;
`
