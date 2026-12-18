import styled from 'styled-components'
import { Thumbnail } from '@shared/components'

export const List = styled.div`
  height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
  padding: 0 var(--padding-s) var(--padding-m);

  &:focus-visible {
    outline: none;
  }
`

export const GroupHeader = styled.div`
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  padding: var(--padding-s) var(--padding-s);
  background-color: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-outline);

  .count {
    margin-left: auto;
  }
`

export const Run = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
`

export const EntityHeader = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-medium);
  min-width: 0;
  padding: 0 var(--padding-s);
  color: var(--md-sys-color-on-surface);

  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .project {
    flex-shrink: 0;
    margin-left: auto;
    color: var(--md-sys-color-outline);
  }
`

export const EntityThumbnail = styled(Thumbnail)`
  width: 48px;
  min-width: 48px;
  height: 27px;
  margin: 0;
  border-radius: var(--border-radius-m);

  .icon {
    font-size: 18px;
  }
`

export const Comment = styled.div`
  border-radius: var(--border-radius-l);
  outline: 1px solid transparent;
  cursor: pointer;

  &:hover {
    background-color: var(--md-sys-color-surface-container-low-hover);
  }

  &.selected {
    outline-color: var(--md-sys-color-primary);
    background-color: var(--md-sys-color-primary-container);
  }
`

export const LoadMore = styled.div`
  padding: var(--padding-m);
  text-align: center;
  color: var(--md-sys-color-outline);
  cursor: pointer;
`
