import clsx from 'clsx'
import * as Styled from './ActivityCheckbox.styled'
import { DoneCheckbox } from '@shared/components/DoneCheckbox/DoneCheckbox'

export interface ActivityCheckboxProps {
  checked: boolean
  disabled?: boolean
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
}

const ActivityCheckbox = ({ checked, disabled = false, onChange }: ActivityCheckboxProps) => {
  return (
    <Styled.Checkbox className={clsx({ checked })}>
      <input checked={checked} disabled={disabled} onChange={onChange} type="checkbox" />
      <DoneCheckbox checked={checked} />
    </Styled.Checkbox>
  )
}

export default ActivityCheckbox
