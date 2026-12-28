import { Button } from '@ynput/ayon-react-components'
import styled, { keyframes } from 'styled-components'

const SlideInAnimation = keyframes`
  from {
    translate: -16px 0;
    opacity: 0;
  }
`

// the panel on the left, above the overlay: an overlay surface like the menus and dialogs
export const ProjectSidebar = styled.div`
  position: fixed;
  z-index: 1100;
  left: 0;
  margin-left: 8px;
  top: 8px;
  height: calc(100% - 16px);
  min-width: 20rem;
  display: flex;
  flex-direction: column;
  outline: none;

  background-color: var(--md-sys-color-surface-overlay);
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--border-radius-l);
  box-shadow: var(--md-sys-elevation-overlay);
  animation: ${SlideInAnimation} 0.1s ease-out;

  overflow: hidden;

  h3 {
    border: none;
    padding-left: var(--padding-m);
    font-weight: 700;
  }

  .project-menu-content {
    position: relative;
    flex-grow: 1;
    padding: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: var(--base-gap-large);

    section {
      background-color: transparent;
      gap: var(--base-gap-large);
      padding: 8px;
      overflow: hidden;

      menu {
        padding: 0;
      }
    }

    .menu-list {
      overflow: auto;
      flex: 1;
      border-radius: 0;
      top: 0 !important;
      height: 100%;
      background: transparent !important;

      /* Make sure table inside is also transparent */
      table {
        background: transparent !important;
      }
    }
  }

  .menu-item {
    justify-content: space-between;
  }
`

export const All = styled.div`
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);

  menu {
    flex: 1;
  }
  /* Override hover color for rows in menu */
  .menu-list td > div:hover {
    background-color: var(--md-sys-color-surface-overlay-hover);
  }
`

export const Divider = styled.hr`
  margin: 0;
  width: 100%;
  border-style: solid;
  opacity: 0.5;
  border-color: var(--md-sys-color-surface-container-highest);
`

export const Search = styled(Button)`
  position: absolute;
  right: 4px;
  top: 4px;
  width: min-content;
  padding: 4px;
`

const FadeInAnimation = keyframes`
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
`

export const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 500;
  background-color: rgba(0, 0, 0, 0.5);
  animation: ${FadeInAnimation} 0.1s ease-in-out;
`
