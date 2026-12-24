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
  justify-content: flex-end;
  gap: var(--base-gap-small);
  flex: 1;
`

// installers of one platform: the platform logo, a chevron when it opens a list of variants
export const PlatformButton = styled.button`
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  border: none;
  border-radius: var(--border-radius-m);
  background-color: transparent;
  color: var(--md-sys-color-outline);
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
  }

  .icon {
    font-size: 16px;
  }

  &:hover,
  &.active {
    background-color: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
`

// list of a platform's variants, rendered in a portal over the page
export const VariantsPopover = styled.div`
  position: fixed;
  z-index: 1000;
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

export const PopoverTitle = styled.div`
  padding: var(--padding-s) var(--padding-m);
  font-size: 12px;
  color: var(--md-sys-color-outline);
`
