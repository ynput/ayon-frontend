import styled from 'styled-components'
import { PanelTabs } from '@shared/components/PanelTabs'

export const FeedContainer = styled.section`
  padding-bottom: 4px;
  overflow: hidden;
  position: relative;

  height: 100%;

  /* the search bar has its own row, so the activities scroll below it rather than under it */
  /* the comment box never grows past the feed, so its attachments scroll instead of pushing the editor out of view */
  display: grid;
  grid-template-rows: auto 1fr minmax(0, auto);
  background-color: var(--md-sys-color-surface-container-low);
`

// the size of the header's filter buttons
export const ScopeTabs = styled(PanelTabs)`
  .hasIcon {
    padding: 4px;
  }
`

export const Warning = styled.div`
  position: absolute;
  left: 8px;
  right: 8px;
  top: 8px;
  z-index: 100;

  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  padding: var(--padding-m) var(--padding-s);
  border-radius: var(--border-radius-m);

  background-color: var(--md-sys-color-on-warning-container);
  color: var(--md-sys-color-warning-container);

  .icon {
    color: inherit;
  }
`

export const FeedContent = styled.ul`
  gap: var(--base-gap-large);
  overflow-y: auto;
  padding: 12px 0 40px;
  margin: 0;
  scrollbar-gutter: stable;

  display: flex;
  flex-direction: column;

  flex-direction: column-reverse;

  &.loading {
    overflow: hidden;
  }
`

export const LoadMore = styled.span`
  padding: 16px 8px;
  color: var(--md-sys-color-outline);
  font-size: 11px;
`

export const Placeholder = styled.div`
  height: 50px;
  border-radius: 8px;
  overflow: hidden;
  margin: 8px 0;
  opacity: 0.5;

  position: relative;
`
