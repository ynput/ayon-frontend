import styled from 'styled-components'
import { Section } from '@ynput/ayon-react-components'

// Idle: subtle three dots in the middle hint the gap is resizable.
// Hover/drag: the dots fade out and a full-length primary pill fades in.
export const Gutter = styled.div`
  position: relative;
  display: flex;
  flex-grow: 0;
  flex-shrink: 0;

  /* widen the grab area without changing the layout gap (insets per layout, see Splitter) */
  &::after {
    content: '';
    position: absolute;
    z-index: 1;
  }

  /* the middle dot (the other two are box-shadows) */
  &::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 2px;
    height: 2px;
    border-radius: 50%;
    translate: -50% -50%;
    background: var(--md-sys-color-outline-variant);
    pointer-events: none;
    transition: opacity 0.1s ease-out;
  }

  /* short delay so the handle doesn't flash when the cursor just passes over */
  &:hover::before {
    opacity: 0;
    transition-delay: 0.2s;
  }

  .splitter-gutter-handle {
    width: 100%;
    height: 100%;
    border-radius: 999px;
    background: var(--md-sys-color-primary);
    opacity: 0;
    transition: opacity 0.1s ease-out;
  }

  &:hover > .splitter-gutter-handle {
    opacity: 0.75;
    transition-delay: 0.2s;
  }

  &.resizing {
    &::before {
      opacity: 0;
      transition-delay: 0s;
    }
    > .splitter-gutter-handle {
      opacity: 0.75;
      transition-delay: 0s;
    }
  }

  /* a gutter without a size can't be grabbed */
  &.collapsed {
    &::before,
    &::after {
      display: none;
    }
  }
`

export const Panel = styled.div`
  position: relative;
  flex-grow: 1;

  /* a panel holding another splitter lays it out as a flex item */
  &.nested {
    display: flex;
  }

  &.hidden {
    display: none !important;
  }
`

export const Splitter = styled.div`
  display: flex;
  flex-wrap: nowrap;

  .splitter-panel & {
    flex-grow: 1;
  }

  /* a hidden panel hides the gutter before it too */
  > .splitter-gutter:has(+ .splitter-panel.hidden) {
    display: none;
  }

  &.horizontal {
    &.resizing,
    > .splitter-gutter {
      cursor: col-resize;
    }
    > .splitter-gutter::before {
      box-shadow: 0 -5px 0 var(--md-sys-color-outline-variant),
        0 5px 0 var(--md-sys-color-outline-variant);
    }
    > .splitter-gutter::after {
      inset: 0 -3px;
    }
  }

  &.vertical {
    flex-direction: column;

    &.resizing,
    > .splitter-gutter {
      cursor: row-resize;
    }
    > .splitter-gutter::before {
      box-shadow: -5px 0 0 var(--md-sys-color-outline-variant),
        5px 0 0 var(--md-sys-color-outline-variant);
    }
    > .splitter-gutter::after {
      inset: -3px 0;
    }
  }

  &.resizing {
    user-select: none;
  }
`

/** Panels stacked in a splitter panel, with the splitter's gap between them */
export const SplitterColumn = styled(Section)`
  height: 100%;
  gap: var(--base-gap-small);
`
