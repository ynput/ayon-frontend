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

export const ClearButton = styled(Button)`
  margin: 0 12px 12px;

  &:hover {
    background-color: var(--md-sys-color-surface-container-highest-hover);
  }
`
