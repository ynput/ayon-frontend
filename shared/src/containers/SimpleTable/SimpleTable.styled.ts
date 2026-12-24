import { Button, theme } from '@ynput/ayon-react-components'
import styled from 'styled-components'

export const TableContainer = styled.div`
  display: flex;

  height: 100%;
  width: 100%;
  overflow: auto;
  padding: 4px;

  &.isLoading {
    overflow: hidden;
  }
  &.fitContent {
    height: auto;
    overflow: visible;
    flex: none;
  }

  /* make error icon smaller */
  .empty-placeholder {
    width: 100%;
    padding: 8px;
    max-width: 240px;
    .icon {
      font-size: 32px;
    }
    h3 {
      ${theme.titleMedium}
    }
  }

  table {
    height: fit-content;
    width: 100%;
    display: grid;
  }

  thead {
    display: none;
  }

  tbody {
    position: relative;
    display: grid;
  }

  tr {
    position: absolute;
    display: flex;
    width: 100%;
    /* transform: set on dynamically */
  }

  td {
    padding: 1px 0px;
    width: 100%;
  }
`

export const Cell = styled.div`
  width: 100%;
  /* a row of the shared size, less the row's 1px padding */
  min-height: calc(var(--size-row) - 2px);
  user-select: none;
  padding: 0px 4px;

  display: flex;
  gap: var(--base-gap-small);
  align-items: center;
  cursor: pointer;

  border-radius: var(--border-radius-m);

  /* not a text button in the row: its class is "text" too */
  .text:not(button) {
    width: 100%;
    overflow: hidden;
    display: flex;
  }

  .value {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: fit-content;
    margin-right: 4px;
    flex: 1; // path ellipsis first before value
  }

  /* a placeholder row */
  &.loading {
    pointer-events: none;
  }

  &:hover,
  tr[data-context-menu-target] & {
    background-color: var(--md-sys-color-surface-container-hover);
  }

  &.selected {
    background-color: var(--md-sys-color-primary-container);
    &:hover,
    tr[data-context-menu-target] & {
      background-color: var(--md-sys-color-primary-container-hover);
    }

    &,
    .icon {
      color: var(--md-sys-color-on-primary-container);
    }

    /* the selected item's name reads stronger, like the active tab */
    .value {
      font-weight: 600;
    }

    /* update expander styles */
    .expander {
      &:hover {
        background-color: var(--md-sys-color-on-primary);
      }
    }

    /* update action buttons */
    .actions {
      .icon:hover {
        background-color: var(--md-sys-color-on-primary);
        color: var(--md-sys-color-primary);
      }
      .pin.active {
        opacity: 0.7;
        font-variation-settings: 'FILL' 1;
      }
    }
  }

  /* badges and actions */
  .badges,
  .actions {
    display: flex;
    align-items: center;
    gap: var(--base-gap-small);
  }

  .badges {
    color: var(--md-sys-color-outline);
    padding-right: 4px;
    white-space: nowrap;

    /* a long one gives way to the row's name */
    .badge-text {
      max-width: 120px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* an icon tag, the size of an action button */
    .badge-icon {
      padding: var(--padding-s);
      color: var(--md-sys-color-on-surface);
    }
  }

  .actions {
    /* hidden while none of its icons show, so its gap doesn't move the badge */
    display: none;
    align-items: center;
    gap: var(--base-gap-small);

    &:has(.icon.show-always, .icon.active) {
      display: flex;
    }

    .icon {
      border-radius: var(--border-radius-m);
      padding: var(--padding-s);
      cursor: pointer;
      display: none;

      &.show-always {
        display: flex;
      }

      &:hover {
        background-color: var(--md-sys-color-surface-container-highest-hover);
      }
      &.active {
        display: flex;
        opacity: 0.7;
        font-variation-settings: 'FILL' 1;
      }
    }
  }

  &:hover {
    .actions {
      display: flex;
      .icon:not(.show-hidden) {
        display: flex;
      }
    }
    &.has-actions .badges {
      display: none;
    }
  }

  &.pinned {
    .actions,
    .pin {
      display: flex;
    }
    .badges {
      display: none;
    }
  }

  .spacer {
    flex: 1;
  }

  /* a mark in front of rows with changes: unsaved, or made in the studio or the project */
  /* a long name is cut before the avatar gets narrower */
  .user-image {
    flex-shrink: 0;
  }

  &.changed-studio {
    --row-mark-color: var(--color-hl-studio);
  }

  &.changed-project {
    --row-mark-color: var(--color-hl-project);
  }

  &.changed {
    --row-mark-color: var(--color-changed);
  }

  &.changed,
  &.changed-studio,
  &.changed-project {
    background-image: linear-gradient(to right, var(--row-mark-color) 4px, transparent 4px);

    .text {
      padding-left: 4px;
    }
  }

  &.inactive {
    .icon,
    .value {
      color: var(--md-sys-color-outline);
    }
  }

  &.disabled {
    opacity: 0.5;
    cursor: not-allowed !important;

    &,
    .value,
    .icon {
      color: var(--md-sys-color-outline);
    }

    &:hover {
      background-color: transparent;
    }

    .value {
      text-decoration: line-through;
    }
  }

  /* filled icon */
  .icon.filled {
    font-variation-settings: 'FILL' 1;
  }

  .image {
    width: auto;
    height: 24px;
    max-height: 24px;
    flex: none;
    object-fit: cover;
    aspect-ratio: 1;

    &.img-start {
      margin-right: 4px;
    }

    &.img-end {
      margin-left: 4px;
    }

    &.circle {
      border-radius: 50%;
    }

    &.square {
      border-radius: 2px;
    }
  }
`

export const Expander = styled(Button)`
  &.expander {
    background-color: unset;
    padding: 2px;
    cursor: pointer;
    &:hover {
      background-color: var(--md-sys-color-surface-container-high-hover);
    }
  }
`

// utility styles for wrapping the table
export const Container = styled.div`
  border-radius: var(--border-radius-m);
  overflow: hidden;
  background-color: var(--md-sys-color-surface-container-low);
  height: 100%;
  flex: 1;

  display: flex;
  flex-direction: column;
  position: relative;
`

export const Header = styled.div`
  padding: 2px;
  width: 100%;
  justify-content: space-between;
  align-items: center;
  position: relative;

  display: flex;
  gap: var(--base-gap-small);

  border-bottom: 1px solid var(--md-sys-color-outline-variant);
`

export const HeaderButton = styled(Button)`
  background-color: unset !important;
  z-index: 110;
  position: relative;

  &.hasIcon {
    padding: 4px;
  }

  &.open {
    background-color: unset !important;
  }

  &:hover {
    background-color: var(--md-sys-color-surface-container-hover) !important;
  }

  &.active {
    background-color: var(--md-sys-color-surface-container-hover) !important;
  }
`
