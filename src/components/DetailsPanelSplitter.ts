import { Splitter } from '@shared/components/Splitter'
import styled from 'styled-components'

// hides the details panel splitter panel and gutter when empty
// IMPORTANT: requires the splitter panel to have className "details"
const DetailsPanelSplitter = styled(Splitter)`
  &:has(.splitter-panel.details:empty) {
    .splitter-panel.details {
      display: none;
    }
    .splitter-gutter {
      display: none;
    }
  }
`

export default DetailsPanelSplitter
