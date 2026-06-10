import React, { FC, useState, useEffect, useMemo, Fragment } from 'react'
import { Button, InputText, theme } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import { TEMPLATE_MAPPING } from '@shared/containers'
import { upperFirst } from 'lodash'

const TemplateInput = styled(InputText)`
  width: 100%;
`

const HintsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
`
const HintGroupLabel = styled.span`
  display: flex;
  flex-direction: column;
  ${theme.labelMedium}
  color: var(--md-sys-color-outline);
`

const Hints = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`

const HintChip = styled(Button)`
  background: var(--md-sys-color-surface-container-high);
  border-radius: 4px;
  padding: 2px 6px;
  font-size: ${theme.bodySmall};
  color: var(--md-sys-color-on-surface);
  cursor: pointer;

  &:hover {
    background: var(--md-sys-color-surface-container-highest);
  }
`

interface NameTemplateSettingProps {
  value: string | undefined
  onChange: (value: string | undefined) => void
}

const NameTemplateSetting: FC<NameTemplateSettingProps> = ({ value, onChange }) => {
  const [localValue, setLocalValue] = useState(value || '')
  const inputId = 'name-template-input'

  useEffect(() => {
    setLocalValue(value || '')
  }, [value])

  const handleBlur = () => {
    onChange(localValue === '' ? undefined : localValue)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onChange(localValue === '' ? undefined : localValue)
    }
  }

  const handleChipClick = (key: string) => {
    const input = document.getElementById(inputId) as HTMLInputElement
    const insertText = `{${key}}`

    if (input && typeof input.selectionStart === 'number') {
      const start = input.selectionStart || 0
      const end = input.selectionEnd || start
      const newValue = localValue.substring(0, start) + insertText + localValue.substring(end)
      setLocalValue(newValue)

      // Need to maintain focus and set cursor position after render
      setTimeout(() => {
        input.focus()
        input.setSelectionRange(start + insertText.length, start + insertText.length)
        onChange(newValue === '' ? undefined : newValue)
      }, 0)
    } else {
      const newValue = localValue + insertText
      setLocalValue(newValue)
      onChange(newValue === '' ? undefined : newValue)
    }
  }

  const groupedOptions = useMemo(() => {
    const groups: Record<string, { key: string; label: string; template: string }[]> = {}
    Object.keys(TEMPLATE_MAPPING).forEach((key) => {
      const parts = key.split('.')
      const group = parts.length > 1 ? parts[0] : 'other'
      const suffix = parts.length > 1 ? parts.slice(1).join('.') : key

      const niceLabel = suffix
        .replace(/([A-Z])/g, ' $1')
        .replace(/^./, (str) => str.toUpperCase())
        .trim()

      if (!groups[group]) groups[group] = []
      groups[group].push({ key, label: niceLabel, template: `{${key}}` })
    })
    return groups
  }, [])

  return (
    <>
      <TemplateInput
        id={inputId}
        value={localValue}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLocalValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="e.g. {task.label} - {version.version}"
      />
      <HintsContainer>
        {Object.entries(groupedOptions).map(([groupName, items]) => (
          <Fragment key={groupName}>
            <HintGroupLabel>{upperFirst(groupName)}</HintGroupLabel>
            <Hints>
              {items.map((item) => (
                <HintChip
                  key={item.key}
                  type="button"
                  data-tooltip={item.template}
                  onMouseDown={(e: React.MouseEvent) => {
                    e.preventDefault() // prevent input losing focus
                    handleChipClick(item.key)
                  }}
                >
                  {item.label}
                </HintChip>
              ))}
            </Hints>
          </Fragment>
        ))}
      </HintsContainer>
    </>
  )
}

export default NameTemplateSetting
