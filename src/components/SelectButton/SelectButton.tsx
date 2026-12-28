import { Button } from '@ynput/ayon-react-components'
import * as Styled from './SelectButton.styled'

export interface SelectButtonOption<T> {
  label: string
  value: T
}

export interface SelectButtonProps<T> {
  value?: T
  options: SelectButtonOption<T>[]
  onChange: (event: { value: T }) => void
  disabled?: boolean
  className?: string
}

// One of a few options as a row of buttons, the selected one highlighted.
export const SelectButton = <T,>({
  value,
  options,
  onChange,
  disabled,
  className,
}: SelectButtonProps<T>) => (
  <Styled.Options role="group" className={className}>
    {options.map((option) => {
      const selected = option.value === value
      return (
        <Button
          key={String(option.value)}
          type="button"
          variant="text"
          label={option.label}
          selected={selected}
          aria-pressed={selected}
          disabled={disabled}
          onClick={() => !selected && onChange({ value: option.value })}
        />
      )
    })}
  </Styled.Options>
)
