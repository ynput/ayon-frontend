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

// the unsaved changes as a tab's content: the table fills the tab, without a frame or column
// headers of its own (the tab's header names it)
export const Changes = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 var(--padding-s) var(--padding-s);

  > section,
  .table-panel {
    flex: 1;
    min-height: 0;
    padding: 0;
    background: transparent;
    border-radius: 0;
  }

  .p-treetable-thead {
    display: none;
  }

  .p-treetable,
  .p-treetable-wrapper,
  .p-treetable-scrollable-wrapper,
  .p-treetable-scrollable-view,
  .p-treetable-scrollable-body {
    background: transparent;
    width: 100%;
  }

  .p-treetable-tbody > tr {
    background: transparent;
  }

  .p-treetable-tbody > tr > td {
    border: none;
    border-radius: var(--border-radius-m);
  }

  /* a long addon name and its badges wrap instead of turning into an ellipsis */
  .p-treetable-tbody > tr > td:first-child {
    white-space: normal;
    word-break: break-word;

    > div {
      flex-wrap: wrap;
      vertical-align: middle;
      max-width: calc(100% - 36px);
    }
  }

  .p-treetable-tbody > tr:hover > td {
    background: var(--md-sys-color-surface-container-high-hover);
  }

  .p-treetable-tbody > tr > td:last-child {
    width: 44px !important;
    padding: 0;
    text-align: right;
  }
`
