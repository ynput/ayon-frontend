import styled from 'styled-components'
import { Toolbar } from '@ynput/ayon-react-components'

export const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
  width: 100%;
  height: 100%;
  overflow: hidden;

  /* the splitter takes the height the toolbar leaves */
  && > .p-splitter {
    flex: 1;
    min-height: 0;
    height: auto;
  }
`

export const Tools = styled(Toolbar)`
  flex-wrap: nowrap;

  .group-by {
    flex-shrink: 0;
    min-width: 150px;
  }
`

// looks like the Products page's TableGridSwitch
export const ViewSwitch = styled.div`
  display: flex;
  flex-shrink: 0;
  gap: var(--base-gap-small);
  background-color: var(--md-sys-color-surface-container-high);
  padding: 2px;
  border-radius: var(--border-radius-m);

  button.hasIcon {
    padding: 4px;
    &:hover:not(.selected) {
      background-color: var(--md-sys-color-surface-container-highest-hover);
    }
  }
`

export const Content = styled.div`
  position: relative;
  height: 100%;
  overflow: hidden;
`
