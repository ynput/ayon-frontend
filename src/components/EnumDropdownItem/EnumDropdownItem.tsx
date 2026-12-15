import { DefaultItemTemplate } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { EnumDropdownOption } from './enumDropdownOption'

const EnumOptionImage = styled.img`
  width: 16px;
  height: 16px;
  object-fit: cover;

  &.circle {
    border-radius: 50%;
  }
`

type EnumDropdownItemProps = {
  option: EnumDropdownOption
  isActive: boolean
  isSelected: boolean
  mixedSelected: string[]
  multiSelect?: boolean
}

// Dropdown item that draws image icons in their shape; `icon` stays for the value template
export const EnumDropdownItem = ({
  option,
  isActive,
  isSelected,
  mixedSelected,
  multiSelect,
}: EnumDropdownItemProps) => {
  const { img } = option
  return (
    <DefaultItemTemplate
      option={img ? { ...option, icon: undefined } : option}
      dataKey="value"
      labelKey="label"
      selected={isSelected ? [option.value] : []}
      mixedSelected={mixedSelected}
      value={isActive ? [option.value] : []}
      multiSelect={multiSelect}
      startContent={
        img ? <EnumOptionImage src={img.src} alt="" className={img.shape} /> : undefined
      }
    />
  )
}
