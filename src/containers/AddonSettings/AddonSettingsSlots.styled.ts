import styled from 'styled-components'
import { Panel as ARCPanel, Section, Toolbar as ARCToolbar } from '@ynput/ayon-react-components'

// a column of the settings page and its toolbar: the same gap as the splitter's between the columns
export const Column = styled(Section)`
  gap: var(--base-gap-small);
`

export const Toolbar = styled(ARCToolbar)`
  gap: var(--base-gap-small);
`

// the addons' sections above the settings
export const Sections = styled.div`
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  gap: var(--base-gap-small);
  width: 100%;
  min-width: 0;
`

// the side panel with tabs, framed like the details panels; it fills the editor's right column
export const Panel = styled(ARCPanel)`
  flex: 1;
  min-height: 0;
  height: 100%;
  gap: 0;
  padding: 0;
  overflow: hidden;
`

// Clear and Save under the Changes tab's title, inside the panel's padding
// the buttons share the width evenly, each at least as wide as its label
export const HeaderToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: var(--base-gap-large);
  padding: 0 var(--padding-m) var(--padding-s);

  > button {
    flex: 1 1 0;
    min-width: max-content;
  }
`

// the unsaved changes as a tab's content
export const Changes = styled.div`
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 0 var(--padding-s) var(--padding-s);

  /* a long addon name or path wraps instead of turning into an ellipsis */
  .value {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  /* an addon's badges go below its name where they don't fit beside it */
  div:has(> .badges) {
    flex-wrap: wrap;

    > .text {
      width: auto;
      /* beside the arrow */
      max-width: calc(100% - 28px);
    }

    > .badges {
      flex-wrap: wrap;
      margin-left: auto;
    }
  }
`
