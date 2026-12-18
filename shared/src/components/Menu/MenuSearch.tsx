import { useEffect, useRef } from 'react'
import styled from 'styled-components'
import { Icon } from '@ynput/ayon-react-components'

const SearchRow = styled.li`
  display: flex;
  align-items: center;
  gap: var(--menu-item-gap);
  /* the menu keeps its width while the results narrow down */
  min-width: 220px;
  min-height: var(--menu-item-height);
  padding: var(--menu-item-padding);
  margin-bottom: 4px;
  border-radius: var(--menu-item-radius);
  background-color: var(--md-sys-color-surface-container-high);
  cursor: text;

  .icon {
    color: var(--md-sys-color-outline);
  }

  input {
    flex: 1;
    width: 0;
    padding: 0;
    border: none;
    outline: none;
    background: none;
    color: var(--md-sys-color-on-surface);
    font: inherit;

    &::placeholder {
      color: var(--md-sys-color-outline);
    }
  }
`

interface MenuSearchProps {
  placeholder?: string
  onChange: (search: string) => void
  /** Enter: picks the first result */
  onSubmit?: () => void
}

/**
 * A search field as the first row of a menu, for a menu item's `node` (give the node a `key`).
 *
 * Uncontrolled: an open submenu keeps its items while their ids stay the same, so a `value` could
 * be an old one. The search is cleared when the field goes, so the menu opens unfiltered again.
 */
export const MenuSearch = ({ placeholder = 'Search', onChange, onSubmit }: MenuSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => () => onChangeRef.current(''), [])

  return (
    <SearchRow
      tabIndex={-1}
      // a submenu focuses its first row when it opens
      onFocus={(e) => e.target === e.currentTarget && inputRef.current?.focus()}
      onClick={() => inputRef.current?.focus()}
    >
      <Icon icon="search" />
      <input
        ref={inputRef}
        autoFocus
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Escape closes the menu
          if (e.key === 'Escape') return
          // the typing is not for the page's shortcuts
          e.stopPropagation()
          if (e.key === 'Enter') {
            e.preventDefault()
            onSubmit?.()
          } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            e.currentTarget.closest('menu')?.querySelector<HTMLElement>('li.menu-item')?.focus()
          }
        }}
      />
    </SearchRow>
  )
}
