import styled from 'styled-components'

export const Card = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--padding-l);
  border-radius: var(--border-radius-l);
  overflow: hidden;

  background-color: var(--md-sys-color-surface-container-low);
  /* border: 1px solid var(--md-sys-color-surface-container-low); */

  flex: 1;

  &.featured {
    background-color: var(--md-sys-color-secondary-container);
    border-color: light-dark(var(--md-sys-color-primary), var(--primary-color));
  }

  svg {
    width: 40px;
    height: 40px;
    fill: var(--md-sys-color-on-surface);
  }
`

export const DownloadLinks = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap);
  margin-top: var(--base-gap);

  overflow: hidden;
  width: 100%;

  button {
    white-space: pre-wrap;
  }
`

// platform variant of an installer (e.g. Linux distribution, macOS Apple Silicon)
export const Variant = styled.span`
  display: flex;
  flex-direction: column;
  align-items: center;
  overflow: hidden;

  .label {
    font-weight: 600;
  }

  .filename {
    font-size: 11px;
    opacity: 0.8;
  }
`
