import { Button } from '@ynput/ayon-react-components'
import styled from 'styled-components'

export const Container = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  z-index: 50;
`

// a quiet surface button on every page: the primary icon keeps it findable without outshining the page
export const DownloadButton = styled(Button)`
  border-radius: 4px 0 0 4px;
  flex: 1;
  max-height: unset;

  .icon {
    color: var(--md-sys-color-primary);
  }

  .icon.chevron {
    color: var(--md-sys-color-on-surface-variant);
  }
`

// variants of the user's platform to choose from
export const Choice = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  width: 340px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--padding-s);
  border-radius: var(--border-radius-l);
  background-color: var(--md-sys-color-surface-container-high);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);

  button:hover {
    background-color: var(--md-sys-color-surface-container-highest);
  }
`

export const ChoiceTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--padding-s) var(--padding-m);
  font-size: 12px;
  color: var(--md-sys-color-outline);

  .hint {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant);
  }
`

export const ChoiceFooter = styled.button`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 2px;
  padding: var(--padding-s) var(--padding-m);
  border: none;
  border-top: 1px solid var(--md-sys-color-outline-variant);
  background-color: transparent;
  color: var(--md-sys-color-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
`

export const CloseButton = styled(Button)`
  border-radius: 0 4px 4px 0;
  left: -4px;
  position: relative;

  .icon {
    color: var(--md-sys-color-on-surface-variant);
  }
`
