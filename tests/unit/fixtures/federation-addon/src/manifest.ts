import { Button } from '@ynput/ayon-react-components'
import { createElement } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'

const Wide = styled(Button)`
  width: 100%;
`

export default () => createPortal(createElement(Wide), document.body)
