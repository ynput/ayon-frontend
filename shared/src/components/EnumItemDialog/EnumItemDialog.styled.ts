import { ComponentProps, ComponentType } from 'react'
import { FormRow } from '@ynput/ayon-react-components'
import styled from 'styled-components'

// typed by hand: the package's types can't name FormRow's own props
export const ColorFormRow: ComponentType<ComponentProps<typeof FormRow>> = styled(FormRow)`
  .field {
    padding: 4px;
    margin: -4px;
  }
`
