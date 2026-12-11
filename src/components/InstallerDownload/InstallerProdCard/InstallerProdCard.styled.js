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
  min-width: 0;

  &.featured {
    background-color: var(--md-sys-color-secondary-container);
    border-color: light-dark(var(--md-sys-color-primary), var(--primary-color));
  }
`

export const Header = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--base-gap-small);

  svg {
    width: 40px;
    height: 40px;
    fill: var(--md-sys-color-on-surface);
  }

  h2 {
    margin: 4px 0 0 0;
  }

  .version {
    font-size: 12px;
    color: var(--md-sys-color-outline);
  }
`

// helps the user pick a variant when the browser can't tell which one fits
export const Hint = styled.p`
  margin: var(--base-gap) 0 0 0;
  font-size: 12px;
  text-align: center;
  color: var(--md-sys-color-on-surface-variant);
`

export const Variants = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
  margin-top: var(--base-gap-large);

  overflow: hidden;
  width: 100%;
`

// one installer variant (e.g. Linux distribution, macOS Apple Silicon)
export const Variant = styled.button`
  display: flex;
  align-items: center;
  gap: var(--base-gap-large);
  width: 100%;
  padding: var(--padding-s) var(--padding-m);
  border: 1px solid transparent;
  border-radius: var(--border-radius-m);
  background-color: transparent;
  color: var(--md-sys-color-on-surface);
  text-align: left;
  cursor: pointer;
  font: inherit;

  & > .icon {
    margin-left: auto;
    color: var(--md-sys-color-outline);
  }

  &:hover {
    background-color: var(--md-sys-color-surface-container-high);
  }

  &.recommended {
    border-color: var(--md-sys-color-primary);
    background-color: var(--md-sys-color-surface-container-high);

    & > .icon {
      color: var(--md-sys-color-primary);
    }

    &:hover {
      background-color: var(--md-sys-color-surface-container-highest);
    }
  }
`

export const VariantIcon = styled.span`
  display: flex;
  flex-shrink: 0;

  svg {
    width: 24px;
    height: 24px;
    fill: var(--md-sys-color-on-surface);
  }
`

export const VariantText = styled.span`
  display: flex;
  flex-direction: column;
  min-width: 0;

  .label {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px var(--base-gap-small);
    font-weight: 600;
  }

  .name {
    white-space: nowrap;
  }

  .detail {
    font-size: 11px;
    color: var(--md-sys-color-on-surface-variant);
  }

  .filename {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--md-sys-color-outline);
  }
`

export const Badge = styled.span`
  padding: 0 6px;
  border-radius: var(--border-radius-m);
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  background-color: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
`
