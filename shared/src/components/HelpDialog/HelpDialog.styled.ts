import { Dialog } from '@ynput/ayon-react-components'
import styled from 'styled-components'

export const Container = styled(Dialog)`
  min-height: 80vh;
  max-height: calc(100vh - var(--padding-m) * 2);
  max-width: calc(100vw - var(--padding-m) * 2);
  overflow: hidden;
  border-radius: var(--border-radius-l);

  .header {
    background: var(--md-sys-color-surface-container-low);
  }

  kbd {
    font-size: 1.1em;
  }
`

export const Heading = styled.h1`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  margin: 0;
`
export const Heading2 = styled.h2`
  margin: 0;
`

export const SearchWrapper = styled.div`
  margin-top: var(--padding-m);
`

export const HelpSections = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: calc(2 * var(--padding-l));
  margin-bottom: var(--padding-l);
`

export const HelpSection = styled.section``

export const ShortcutsList = styled.table`
  padding: 0;
  margin: 0;
  width: 100%;
  background: var(--md-sys-color-surface-container-highest);
  padding: 0 0 0 var(--padding-m);
  border-radius: var(--border-radius-l);
  overflow: hidden;

  th,
  td {
    padding: var(--padding-m) 0;
    white-space: nowrap;
  }

  th {
    text-align: left;
  }

  td {
    text-align: right;
  }

  kbd + kbd {
    margin-left: var(--padding-s);
  }

  kbd:last-of-type {
    margin-right: var(--padding-m);
  }
`
