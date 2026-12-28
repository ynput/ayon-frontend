import styled from 'styled-components'

export const Message = styled.span`
  color: var(--md-sys-color-outline);
`

export const List = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
`

export const Row = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-medium);
  height: 32px;
  width: 100%;
  padding: 0 4px;
  border: none;
  border-radius: var(--border-radius-m);
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;

  &:hover {
    background-color: var(--md-sys-color-surface-container-high);
  }

  /* the package under the name, so long file names fit */
  &.variant {
    height: 44px;
    padding-left: 48px;

    .text {
      flex-direction: column;
      align-items: stretch;
      gap: 0;
    }

    .value {
      flex: none;
      text-align: left;
    }
  }

  .chevron {
    flex-shrink: 0;
    width: 20px;
  }

  .info {
    display: flex;
    align-items: center;
    gap: var(--base-gap-medium);
    flex: 1;
    min-width: 0;
  }

  .text {
    display: flex;
    align-items: center;
    gap: var(--base-gap-medium);
    flex: 1;
    min-width: 0;
  }

  .platform-icon {
    display: flex;
    flex-shrink: 0;

    svg {
      width: 18px;
      height: 18px;
      fill: var(--md-sys-color-on-surface);
    }
  }

  .label {
    flex-shrink: 0;
  }

  &:not(.variant) .label {
    font-weight: 600;
  }

  .value {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    text-align: right;
    font-size: 12px;
    color: var(--md-sys-color-on-surface-variant);

    &.muted {
      color: var(--md-sys-color-outline);
    }
  }

  .warning {
    color: var(--md-sys-color-warning);
  }

  /* above the Button component own flex: 1 */
  && > button {
    flex: none;
    width: auto;
    padding: 4px;
  }
`

export const GroupHeader = styled(Row).attrs({ as: 'button', type: 'button' })`
  cursor: pointer;
`
