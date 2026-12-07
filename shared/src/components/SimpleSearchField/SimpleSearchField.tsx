import { Button, InputText } from '@ynput/ayon-react-components'
import { ChangeEvent, useRef } from 'react'
import styled from 'styled-components'

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  position: relative;
  flex-grow: 1;
  flex-shrink: 1;
  min-width: 0;
  padding: 0;
  border-radius: var(--border-radius-m);

  &:focus-within {
    outline: -webkit-focus-ring-color auto 1px;
    outline-offset: 1px;
  }
`

const SearchInput = styled(InputText)`
  flex-grow: 1;
  padding-left: calc(32px + var(--padding-s));
  padding-right: calc(32px + var(--padding-s));
  margin: 0;
  flex-shrink: 1;
  min-width: 0;

  &:focus-visible {
    outline: none;
  }
`

const SearchButton = styled(Button)`
  position: absolute;
  left: 0;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
`

const CloseButton = styled(Button)`
  position: absolute;
  right: 0;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
`

export type SimpleSearchFieldProps = {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
}

// A basic search field with a placeholder and a clear button which only appears when text is entered
export function SimpleSearchField({
  value,
  onChange,
  placeholder,
  autoFocus,
}: SimpleSearchFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)

  return (
    <Container className="simple-search-field">
      <SearchButton
        icon="search"
        variant="text"
        onClick={() => inputRef.current?.focus()}
        data-tooltip="Search"
      />
      <SearchInput
        ref={inputRef}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          onChange(e.target.value)
        }}
        onKeyDown={(e) => {
          // the first Escape clears the search, the next one reaches a dialog around it
          if (e.key === 'Escape' && value) {
            e.preventDefault()
            e.stopPropagation()
            onChange('')
          }
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      {value && (
        <CloseButton
          icon="close"
          variant="text"
          onClick={() => onChange('')}
          data-tooltip="Clear search"
        />
      )}
    </Container>
  )
}
