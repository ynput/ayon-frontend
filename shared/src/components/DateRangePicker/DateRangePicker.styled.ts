import { Button, DateRangePicker } from '@ynput/ayon-react-components'
import styled from 'styled-components'

export const Container = styled.div`
  display: inline-flex;
`

/** ARC's field as small text, or a round dashed button without dates */
export const Picker = styled(DateRangePicker)`
  && {
    width: auto;
    height: auto;
    border: none;
    border-radius: 4px;
    background: none;
  }

  button {
    padding: 2px 4px;
    font: inherit;
    font-size: 0.85em;
    color: var(--md-sys-color-outline);

    &:hover,
    &.open {
      background-color: var(--md-sys-color-surface-container-highest-hover);
    }

    .icon {
      display: none;
    }
  }

  &&.empty {
    margin: 2px;
    border-radius: 50%;

    button {
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      border: 1px dashed var(--md-sys-color-outline);
      border-radius: 50%;
    }

    .icon {
      display: flex;
      font-size: 14px;
      color: var(--md-sys-color-outline);
    }

    /* the label, empty */
    .icon + span {
      display: none;
    }
  }
`

export const Content = styled.div`
  display: flex;
  flex-direction: column;
`

export const Sides = styled.div`
  display: flex;
  gap: var(--base-gap-small);
  padding: 12px 12px 0;
`

/** the start or end date: a click makes the calendar set that one */
export const Side = styled.div`
  display: flex;
  flex: 1;
  align-items: center;
  height: 40px;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--border-radius-m);

  &.active {
    border-color: var(--md-sys-color-primary);
  }

  button {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: center;
    height: 100%;
    padding: 0 8px;
    border: none;
    border-radius: inherit;
    background: none;
    color: var(--md-sys-color-on-surface);
    font: inherit;
    text-align: left;
    cursor: pointer;

    span:not(.icon) {
      font-size: 11px;
      line-height: 14px;
      color: var(--md-sys-color-outline);
    }

    &:hover {
      background-color: var(--md-sys-color-surface-container-highest-hover);
    }
  }

  .clear {
    flex: none;

    .icon {
      font-size: 16px;
    }
  }
`

export const ClearButton = styled(Button)`
  margin: 0 12px 12px;

  &:hover {
    background-color: var(--md-sys-color-surface-container-highest-hover);
  }
`
