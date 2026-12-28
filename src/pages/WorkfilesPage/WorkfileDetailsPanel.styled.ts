import styled from 'styled-components'
import { Content } from '@shared/containers/DetailsPanel/components/DetailsPanelHeader/DetailsPanelHeader.styled'
import { Panel as DetailsPanel } from '@shared/containers/DetailsPanel/DetailsPanel.styled'

// the frame of the other details panels, without tabs: a workfile has only its details
export const Panel = styled(DetailsPanel)`
  flex: 1;
  min-height: 0;
  /* as wide as the pane, not as its content; not clipped: the slide out opens to its left */
  width: 100%;
  min-width: 0;
  box-shadow: none;
  z-index: unset;

  .tabbed-panel-tabs {
    display: none;
  }

  .tabbed-panel-head {
    padding-bottom: var(--padding-m);
  }
`

// the whole name, on as many lines as it needs: the end has the version
export const Name = styled.h2`
  grid-column: 1 / -1;
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  overflow-wrap: anywhere;
`

// next to the thumbnail: the type and tags, then the author
export const HeaderLines = styled(Content)`
  gap: var(--base-gap-small);
`

export const Tags = styled.div`
  display: flex;
  gap: var(--base-gap-small);
  overflow: hidden;
`

// at the right end of the actions row, where other entities have their priority
export const StatusSlot = styled.div`
  display: flex;
  justify-content: flex-end;
  min-width: 0;
`

// the sections scroll in themselves, below the header
export const Details = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 12px;
  overflow-y: auto;
  padding: 0 8px 8px;
`
