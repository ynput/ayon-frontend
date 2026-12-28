import { FC, useMemo } from 'react'
import styled from 'styled-components'
import { getMixedCounts, type MixedChange } from '@ynput/ayon-react-components'
import type { CellValue } from '@shared/containers/ProjectTreeTable/widgets/CellWidget'
import {
  TextWidget,
  BooleanWidget,
  DateWidget,
  EnumWidget,
  TagsWidget,
} from '@shared/containers/ProjectTreeTable/widgets'
import { useScopedStatuses } from '@shared/hooks/useScopedStatuses'
import { useScopedTypes } from '@shared/hooks/useScopedTypes'
import { useAttributeEnumOptions } from '@shared/hooks/useAttributeEnumOptions'
import { lazyComponent } from '@shared/util/lazyComponent'

// the markdown field brings the rich text editor: load it with the first one shown
const MarkdownWidget = lazyComponent(() =>
  import('@shared/containers/ProjectTreeTable/widgets/MarkdownWidget').then(
    (m) => m.MarkdownWidget,
  ),
)
import { getEnumErrorText, hasEnumOptions, toDropdownErrorText } from '@shared/util/attributeEnum'
// Import AttributeField as a type to avoid runtime circular dependency with DetailsPanelAttributesEditor
import type { AttributeField } from '../DetailsPanelAttributesEditor'
import type { DetailsPanelEntityData, EnumItem } from '@shared/api'
import { isAllDayEndDate } from './RenderFieldWidgetHelpers'
import ColorFieldWidget from './ColorFieldWidget'

const FieldValueText = styled.div`
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const DateValue = styled.div`
  display: flex;
  align-items: center;
  width: 100%;

  > span:first-child {
    flex: 1;
  }
`

const StyledEnumWidget = styled(EnumWidget)`
  .enum,
  .edit-trigger {
    &:hover {
      background-color: unset;
    }
  }
  &:hover {
    background-color: unset;
  }
`

const StyledTagsWidget = styled(TagsWidget)`
  &.enum:hover {
    background-color: unset;
  }
`

interface RenderFieldWidgetProps {
  field: AttributeField
  value: any
  isEditing: boolean
  isReadOnly: boolean
  isMixed: boolean
  onChange: (fieldName: string, value: CellValue | CellValue[]) => void
  // several entities: values to add to and remove from the list field of each of them
  onMixedChange?: (fieldName: string, change: MixedChange) => void
  onCancelEdit: () => void
  onExpand?: () => void
  entities?: DetailsPanelEntityData[]
  entityType?: string
  projectName?: string
}

const RenderFieldWidget: FC<RenderFieldWidgetProps> = ({
  field,
  value,
  isEditing,
  isReadOnly,
  isMixed,
  onChange,
  onMixedChange,
  onCancelEdit,
  onExpand,
  entities = [],
  entityType = 'task',
  projectName,
}) => {
  const { type, widget } = field.data
  const widgetCommonProps = {
    isEditing: isEditing && !isReadOnly,
    isReadOnly: isReadOnly,
    isInherited: false,
    onChange: (newValue: CellValue | CellValue[]) => onChange(field.name, newValue),
  }

  // Hooks must be called at top level - not inside conditions
  const projectNames = entities.map((entity) => entity.projectName)
  const scopedStatuses = useScopedStatuses(projectNames, [entityType])
  const scopedTypes = useScopedTypes(projectNames, entityType)
  // resolvers are project scoped; a multi project selection uses the first project
  const enumProjectName = projectName || projectNames[0]
  const {
    options: attributeEnumOptions,
    isLoading: isLoadingEnum,
    isError: isEnumError,
    errorMessage: enumErrorMessage,
  } = useAttributeEnumOptions(field.data, { projectName: enumProjectName })
  const enumError = isEnumError ? getEnumErrorText(enumErrorMessage) : undefined
  // a list field of several entities: how many of them have each value
  const mixedCounts = useMemo(() => {
    if (!onMixedChange || entities.length < 2 || type !== 'list_of_strings') return undefined
    return getMixedCounts(
      entities.map((entity) => {
        const value =
          field.name === 'tags'
            ? entity.tags
            : field.name.startsWith('attrib.')
            ? entity.attrib?.[field.name.slice('attrib.'.length)]
            : undefined
        return Array.isArray(value) ? value.map(String) : []
      }),
    )
  }, [onMixedChange, entities, type, field.name])
  const mixedProps = mixedCounts && {
    mixedCounts,
    mixedTotal: entities.length,
    mixedLabel: `${entityType}s`,
    onMixedChange: (change: MixedChange) => onMixedChange?.(field.name, change),
  }

  const isMidnightExclusive = isAllDayEndDate(field.name, entities)

  // Format the value for display
  let displayValue = value === null || value === undefined ? '' : value
  const labelValue = field.data.title || field.name
  // "Select tags…", but keep acronyms such as "FPS" as they are
  const placeholderLabel = /^[A-Z][a-z]/.test(labelValue)
    ? labelValue[0].toLowerCase() + labelValue.slice(1)
    : labelValue

  const isEmptyValue =
    value === null ||
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  if (type !== 'boolean' && isReadOnly && !isMixed && isEmptyValue) {
    return <FieldValueText>—</FieldValueText>
  }

  // Handle different field types
  switch (true) {
    case type === 'boolean':
      return (
        <BooleanWidget value={Boolean(displayValue)} {...widgetCommonProps} style={{ margin: 0 }} />
      )

    case type === 'datetime':
      return (
        <DateValue>
          <DateWidget
            value={displayValue}
            {...widgetCommonProps}
            onCancelEdit={onCancelEdit}
            isMidnightExclusive={isMidnightExclusive}
          />
        </DateValue>
      )

    case widget === 'color':
      return (
        <ColorFieldWidget
          value={typeof value === 'string' && value ? value : undefined}
          isEditing={isEditing}
          placeholder={`Select ${placeholderLabel}…`}
          onChange={(colour) => onChange(field.name, colour)}
          onCancelEdit={onCancelEdit}
        />
      )

    case widget === 'tags':
      return (
        <StyledTagsWidget
          value={Array.isArray(displayValue) ? displayValue : []}
          options={attributeEnumOptions}
          projectName={enumProjectName}
          // entities of one project, the tag goes to its anatomy
          isProjectTags={field.name === 'tags' && new Set(projectNames).size <= 1}
          pt={{ template: { style: { height: 32 }, className: 'enum' } }}
          placeholder={isMixed ? `Mixed ${placeholderLabel}` : `Select ${placeholderLabel}…`}
          {...mixedProps}
          onCancelEdit={onCancelEdit}
          align="right"
          {...widgetCommonProps}
        />
      )

    case hasEnumOptions(field.data): {
      const isListType = type?.includes('list')
      let valueArray = []

      if (isListType) {
        valueArray = Array.isArray(displayValue) ? displayValue : []
      } else if (isMixed) {
        valueArray = []
      } else {
        valueArray = [displayValue]
      }

      // Use scoped statuses/types based on field name
      let enumOptions: EnumItem[] = attributeEnumOptions.map((item) => ({
        value: item.value,
        label: item.label,
        icon: item.icon,
        color: item.color,
        group: item.group,
        hidden: item.hidden,
      }))
      if (
        field.name === 'status' &&
        entities.length > 0 &&
        scopedStatuses &&
        scopedStatuses.length > 0
      ) {
        enumOptions = scopedStatuses.map((status) => ({
          value: status.name,
          label: status.name,
          icon: status.icon,
          color: status.color,
        }))
      }
      if (
        field.name === 'taskType' &&
        entities.length > 0 &&
        scopedTypes &&
        scopedTypes.length > 0
      ) {
        enumOptions = scopedTypes.map((t) => ({
          value: t.name,
          label: t.name,
          icon: t.icon,
          color: t.color,
        }))
      }

      if (field.allowNone && !!valueArray.length && !isListType) {
        // Check if current field has a value (for single value fields)
        const hasCurrentValue = displayValue && displayValue !== ''
        if (hasCurrentValue) {
          enumOptions = [
            { value: '', label: `No ${field.data.title || field.name}` },
            ...enumOptions,
          ]
        }
      }

      return (
        <StyledEnumWidget
          data-tooltip={enumError}
          value={valueArray}
          options={enumOptions}
          type={type}
          // coloured values as in the tables: a status filled, a type with only its icon coloured,
          // other values tinted
          pill={field.name === 'status' ? 'filled' : 'tinted'}
          pt={{
            template: {
              style: { height: 32 },
              className: 'enum',
              iconOnlyColor: ['folderType', 'taskType', 'productType'].includes(field.name),
            },
          }}
          placeholder={
            enumError
              ? `Could not load ${labelValue}`
              : isMixed
              ? `Mixed ${placeholderLabel}`
              : `Select ${placeholderLabel}…`
          }
          error={toDropdownErrorText(enumError)}
          onCancelEdit={onCancelEdit}
          align="right"
          enableCustomValues={field.enableCustomValues}
          isLoadingOptions={isLoadingEnum}
          search={field.enableSearch ?? enumOptions.length >= 5}
          sortBySelected={!enumOptions}
          {...mixedProps}
          {...widgetCommonProps}
        />
      )
    }

    case type === 'string' || type === 'integer' || type === 'float':
    default:
      if (widget === 'markdown') {
        return (
          <MarkdownWidget
            value={displayValue.toString()}
            onCancelEdit={onCancelEdit}
            onExpand={onExpand}
            showExpand={!!onExpand}
            {...widgetCommonProps}
          />
        )
      } else {
        return (
          <FieldValueText>
            <TextWidget
              value={displayValue.toString()}
              onCancelEdit={onCancelEdit}
              type={type as 'string' | 'integer' | 'float'}
              {...widgetCommonProps}
            />
          </FieldValueText>
        )
      }
  }
}

export default RenderFieldWidget
