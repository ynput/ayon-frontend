import { useState, type KeyboardEvent } from 'react'
import clsx from 'clsx'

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

// One of a few options as a row of buttons, in place of primereact's SelectButton (single choice,
// not unselectable): the same DOM and classes, so the theme's .p-selectbutton styles still apply.
export const SelectButton = <T,>({
  value,
  options,
  onChange,
  disabled,
  className,
}: SelectButtonProps<T>) => {
  const [focused, setFocused] = useState<T | null>(null)

  const select = (option: SelectButtonOption<T>) => {
    if (disabled || option.value === value) return
    onChange({ value: option.value })
  }

  const onKeyDown = (event: KeyboardEvent, option: SelectButtonOption<T>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    select(option)
  }

  return (
    <div className={clsx('p-selectbutton p-buttonset p-component', className)} role="group">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <div
            key={String(option.value)}
            className={clsx('p-button p-component', {
              'p-highlight': selected,
              'p-disabled': disabled,
              'p-focus': focused === option.value,
            })}
            role="button"
            aria-label={option.label}
            aria-pressed={selected}
            tabIndex={disabled ? undefined : 0}
            onClick={() => select(option)}
            onKeyDown={(event) => onKeyDown(event, option)}
            onFocus={() => setFocused(option.value)}
            onBlur={() => setFocused(null)}
          >
            <span className="p-button-label p-c">{option.label}</span>
          </div>
        )
      })}
    </div>
  )
}
