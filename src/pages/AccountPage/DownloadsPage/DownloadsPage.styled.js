import styled from 'styled-components'

export const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);

  max-width: 960px;
  width: 100%;
  padding-top: 16px;

  overflow: hidden;
`

export const Header = styled.header`
  display: flex;
  gap: var(--base-gap-large);
  width: 100%;
`

export const All = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);

  overflow: auto;
  padding-bottom: 16px;
`

export const Installer = styled.div`
  width: 100%;
  display: flex;
  gap: var(--base-gap-large);
  padding: var(--padding-s) var(--padding-m);
  border-radius: var(--border-radius-m);
  align-items: center;

  .version {
    flex-shrink: 0;
    min-width: 80px;
    font-weight: 600;
  }

  &:hover {
    background-color: var(--md-sys-color-surface-container);
  }
`

export const Platforms = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--base-gap-small);
  flex: 1;
`

// one installer of the version: platform or distribution logo with the variant label
export const PlatformButton = styled.button`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: none;
  border-radius: var(--border-radius-m);
  background-color: transparent;
  color: var(--md-sys-color-outline);
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
  }

  &:hover {
    background-color: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
`
