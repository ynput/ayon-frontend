import {
  Dispatch,
  FC,
  FocusEvent,
  ReactNode,
  SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  BorderedSection,
  Dropdown,
  InputSwitch,
  InputText,
  LabelWithNameField,
} from '@ynput/ayon-react-components'
import { camelCase, startCase, upperFirst } from 'lodash'
import styled from 'styled-components'
import { MinMaxField, EnumSourceField } from './components'
import type { AttributeData, AttributeModel } from '@shared/api'
import {
  UIAttributeType,
  UI_TYPE_OPTIONS,
  UI_TYPE_FIELDS,
  UI_TYPE_EXCLUDE,
  backendToUiType,
  uiTypeToBackend,
  WIDGET_UNDEFINED_KEY,
} from './attributeTypeMap'

const RowFieldGroup = styled.div`
  display: flex;
  flex-direction: row;
  gap: var(--base-gap-large);
  align-items: center;
`

const Sections = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
`

const SectionFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
`

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
`

const FieldLabel = styled.label`
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
`

const SwitchRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--base-gap-large);
`

export interface AttributeEditorFieldProps {
  label: string
  tooltip?: string
  children: ReactNode
}

/** a field of the attribute editor: its label above it. Hosts use it for their own fields. */
export const AttributeEditorField: FC<AttributeEditorFieldProps> = ({
  label,
  tooltip,
  children,
}) => (
  <Field data-tooltip={tooltip}>
    <FieldLabel>{label}</FieldLabel>
    {children}
  </Field>
)

// Must match the server's ATTRIBUTE_NAME_REGEX, one invalid name rejects the whole attribute set
export const ATTRIBUTE_NAME_REGEX = /^[a-zA-Z0-9]{2,64}$/

/** the default name of a new attribute: camelCase, a label that is a valid one already stays as is */
export const toAttributeName = (title: string): string =>
  /^[a-z][a-zA-Z0-9]*$/.test(title) ? title : camelCase(title)

export interface AttributeScopeOption {
  value: string
  label: string
}

export const ATTRIBUTE_SCOPE_OPTIONS: AttributeScopeOption[] = [
  { value: 'project', label: 'Project' },
  { value: 'folder', label: 'Folder' },
  { value: 'task', label: 'Task' },
  { value: 'product', label: 'Product' },
  { value: 'version', label: 'Version' },
  { value: 'representation', label: 'Representation' },
  { value: 'user', label: 'User' },
  { value: 'list', label: 'List' },
]

interface GlobalFieldEntry {
  value: keyof AttributeData
  scope: NonNullable<AttributeModel['scope']>[number][] | null
}

const GLOBAL_FIELDS: GlobalFieldEntry[] = [
  { value: 'description', scope: null },
  { value: 'example', scope: null },
  { value: 'default', scope: ['project'] },
  {
    value: 'inherit',
    scope: ['project', 'folder', 'task', 'product', 'version', 'representation', 'user'],
  },
]

type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

/** Access level per user group or user, e.g. { artists: 10 }. Edited only through `renderAccess`. */
export type AttributeAccessMap = Record<string, number>

/**
 * An attribute definition as the editor sees it. Core attributes use it as is; addons (Planner,
 * Time Tracker, ...) convert their own definitions to it and back.
 */
export type AttributeForm = PartialBy<AttributeModel, 'scope' | 'position'> & {
  access?: AttributeAccessMap
}

export type AttributeEditorExcludes = (keyof Omit<AttributeForm, 'data'> | keyof AttributeData)[]

export interface AttributeAccessSlotProps {
  value: AttributeAccessMap
  onChange: (access: AttributeAccessMap) => void
}

export const validateAttributeName = (
  name: string,
  existingNames: string[],
  nameRegex: RegExp = ATTRIBUTE_NAME_REGEX,
): string => {
  if (existingNames.includes(name)) return 'This attribute already exists'
  if (!nameRegex.test(name)) {
    return nameRegex === ATTRIBUTE_NAME_REGEX
      ? 'Invalid attribute name: use 2-64 letters or digits, no spaces or symbols'
      : 'Invalid attribute name'
  }
  return ''
}

export interface AttributeEditorFormProps {
  value: AttributeForm
  /** a state setter: the form sends updater functions */
  onChange: Dispatch<SetStateAction<AttributeForm>>
  /** a definition not saved yet: name and type can only be set while new */
  isNew: boolean
  /** fields the host's server does not support */
  excludes?: AttributeEditorExcludes
  /** options of the scope field; core entity types by default */
  scopeOptions?: AttributeScopeOption[]
  /** the name generated from the title while the definition is new */
  formatName?: (title: string) => string
  error?: string
  /**
   * The access editor. Access is a Power Pack feature, so its UI never lives in this package: the
   * host passes it in. Without it the form shows no access field and leaves `access` unchanged.
   */
  renderAccess?: (props: AttributeAccessSlotProps) => ReactNode
  /** host-specific fields, rendered after the type fields */
  children?: ReactNode
  /**
   * Called with the latest value when a change is complete: right after a toggle or a select
   * changes, and when a text field loses focus. Lets a host save as the user edits.
   */
  onCommit?: (value: AttributeForm) => void
  autoFocus?: boolean
  /** the field type picked in the form: a select with no options yet is still a select */
  onTypeChange?: (uiType: UIAttributeType) => void
}

export const AttributeEditorForm: FC<AttributeEditorFormProps> = ({
  value: formData,
  onChange: setFormData,
  isNew,
  excludes = [],
  scopeOptions = ATTRIBUTE_SCOPE_OPTIONS,
  formatName = toAttributeName,
  error,
  renderAccess,
  children,
  onCommit,
  autoFocus = true,
  onTypeChange,
}) => {
  const [uiType, setUiType] = useState<UIAttributeType>(() =>
    backendToUiType(formData.data?.type, formData.data?.enum, formData.data?.enumResolver),
  )
  const isDecimal = formData.data?.type === 'float'

  // another definition was loaded into the form (a new one's name changes as its title is typed)
  const definitionKey = isNew ? null : formData.name
  useEffect(() => {
    setUiType(
      backendToUiType(formData.data?.type, formData.data?.enum, formData.data?.enumResolver),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definitionKey])

  // commit after the state update a discrete change made has rendered
  const pendingCommit = useRef(false)
  useEffect(() => {
    if (!pendingCommit.current) return
    pendingCommit.current = false
    onCommit?.(formData)
  }, [formData, onCommit])
  const commitNext = () => {
    if (onCommit) pendingCommit.current = true
  }
  // edits that come in bursts (enum items): commit once they settle
  const latest = useRef(formData)
  latest.current = formData
  const onCommitRef = useRef(onCommit)
  onCommitRef.current = onCommit
  const commitTimer = useRef<ReturnType<typeof setTimeout>>()
  const flushCommit = () => {
    clearTimeout(commitTimer.current)
    commitTimer.current = undefined
    onCommitRef.current?.(latest.current)
  }
  const commitSoon = () => {
    if (!onCommit) return
    clearTimeout(commitTimer.current)
    commitTimer.current = setTimeout(flushCommit, 800)
  }
  // another definition is selected before they settle: commit them anyway
  useEffect(
    () => () => {
      if (commitTimer.current) flushCommit()
    },
    [],
  )

  const setTopLevelData = <K extends keyof Omit<AttributeForm, 'data'>>(
    key: K,
    value: AttributeForm[K],
  ) => setFormData((d) => ({ ...d, [key]: value }))

  const setData = <K extends keyof AttributeData>(key: K, value: AttributeData[K]) =>
    setFormData((d) => ({ ...d, data: { ...d.data, [key]: value } }))

  // a text field lost focus: commit unless the focus stays in the same field group
  const handleBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!onCommit) return
    const target = e.target as HTMLElement
    if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') return
    if (target.getAttribute('type') === 'checkbox') return
    // the label and name commit on their own
    if (target.closest('[data-self-commit]')) return
    flushCommit()
  }

  let dataFields: (keyof AttributeData)[] = []

  // add global fields, only if scope are null (all) or the scope is included
  GLOBAL_FIELDS.forEach((globalField) => {
    if (!globalField?.scope || globalField?.scope?.some((s) => formData.scope?.includes(s))) {
      dataFields.push(globalField.value)
    }
  })

  const typeFields = [
    ...(UI_TYPE_FIELDS[uiType] ?? []),
    ...(uiType === 'select' && formData.data?.type === 'list_of_strings'
      ? (['minItems', 'maxItems'] as (keyof AttributeData)[])
      : []),
  ]
  const typeExclude = UI_TYPE_EXCLUDE[uiType] ?? []
  dataFields = [...dataFields, ...typeFields].filter((f) => !typeExclude.includes(f))

  const handleResolverChange = (resolverName: string | undefined) => {
    setData('enumResolver', resolverName)
    commitNext()
    if (!resolverName) return

    if (!formData.data?.title) setData('title', startCase(resolverName))
    if (isNew && !formData.name) setTopLevelData('name', formatName(resolverName))
  }

  type CustomFieldRenderer = (value: any, onChange: (newValue: any) => void) => JSX.Element | null
  const customFields: {
    enum: CustomFieldRenderer
    inherit: CustomFieldRenderer
    booleanDefault: CustomFieldRenderer
  } = {
    enum: (value = [], onChange) => (
      <EnumSourceField
        enumValues={value}
        enumResolver={formData.data?.enumResolver}
        enumResolverSettings={formData.data?.enumResolverSettings}
        allowResolverSettings={!excludes.includes('enumResolverSettings')}
        onChangeEnum={(v) => {
          onChange(v)
          commitSoon()
        }}
        onChangeResolver={handleResolverChange}
        onChangeResolverSettings={(settings) => {
          setData('enumResolverSettings', settings)
          commitNext()
        }}
      />
    ),
    inherit: (value, onChange) => (
      <InputSwitch
        checked={value}
        onChange={(e) => {
          onChange((e.target as HTMLInputElement).checked)
          commitNext()
        }}
      />
    ),
    booleanDefault: (value, onChange) => (
      <InputSwitch
        checked={value}
        onChange={(e) => {
          onChange((e.target as HTMLInputElement).checked)
          commitNext()
        }}
      />
    ),
  }

  const handleNameChange = useCallback(
    (name: string) => setFormData((d) => (d.name === name ? d : { ...d, name })),
    [setFormData],
  )

  // without a name field the name still follows the label
  const handleLabelChange = (title: string) => {
    setData('title', title)
    if (isNew) setTopLevelData('name', formatName(title))
  }

  // LabelWithNameField sends names typed by hand through the format too: keep those as typed, the
  // validation tells the user when one is not allowed
  const formatLabelOnly = (text: string) =>
    text === (formData.data.title ?? '') ? formatName(text) : text.trim()

  const handleUiTypeChange = (v: string[]) => {
    const newUiType = v[0] as UIAttributeType
    setUiType(newUiType)
    onTypeChange?.(newUiType)
    setFormData((d) => {
      const data: AttributeData = {
        ...d.data,
        type: uiTypeToBackend(newUiType, isDecimal),
        widget: undefined,
      }
      // Clear the fields of other types (enum, regex, lengths, min and max), they are hidden
      // now but would still be saved, and the server rejects every value against them
      Object.values(UI_TYPE_FIELDS)
        .flat()
        .filter((field) => !UI_TYPE_FIELDS[newUiType].includes(field))
        .forEach((field) => Object.assign(data, { [field]: undefined }))
      if (newUiType !== 'select') {
        data.enumResolver = undefined
        data.enumResolverSettings = undefined
        data.minItems = undefined
        data.maxItems = undefined
      }
      return { ...d, data }
    })
    commitNext()
  }

  const selectedOption = UI_TYPE_OPTIONS.find((o) => o.value === uiType)
  const widgets = selectedOption?.widgets

  const showEnum = dataFields.includes('enum') && !excludes.includes('enum')

  const showAccess = !!renderAccess && !excludes.includes('access')

  const settings = (
    <SectionFields>
      {!excludes.includes('title') && !excludes.includes('name') && (
        <div data-self-commit>
          <LabelWithNameField
            labelValue={formData.data.title ?? ''}
            nameValue={formData.name}
            nameFormat={formatLabelOnly}
            nameLocked={!isNew}
            labelPlaceholder="Attribute label"
            nameInfo={
              isNew
                ? 'Internal identifier used by the API.'
                : 'Name cannot be changed after creation.'
            }
            autoFocus={autoFocus}
            onLabelChange={(title) => setData('title', title)}
            onLabelCommit={flushCommit}
            onNameChange={handleNameChange}
            onNameCommit={commitNext}
          />
        </div>
      )}
      {!excludes.includes('title') && excludes.includes('name') && (
        <AttributeEditorField label="Label">
          <InputText
            aria-label="Label"
            value={formData.data.title ?? ''}
            placeholder="Attribute label"
            onChange={(e) => handleLabelChange(e.target.value)}
            autoFocus={autoFocus}
          />
        </AttributeEditorField>
      )}
      {!excludes.includes('scope') && (
        <AttributeEditorField label="Scope">
          <Dropdown
            options={scopeOptions}
            disabled={formData.builtin}
            value={formData.scope || []}
            onChange={(v) => {
              setTopLevelData('scope', v as AttributeModel['scope'])
              commitNext()
            }}
            multiSelect
            widthExpand
          />
        </AttributeEditorField>
      )}
      {!excludes.includes('type') && (
        <AttributeEditorField label="Field type">
          <RowFieldGroup>
            <Dropdown
              value={[uiType]}
              disabled={formData.builtin || !isNew}
              valueIcon={UI_TYPE_OPTIONS.find((o) => o.value === uiType)?.icon}
              options={UI_TYPE_OPTIONS}
              onChange={handleUiTypeChange}
              minSelected={1}
              widthExpand
              style={{ flex: 1 }}
            />
            {widgets && widgets.length > 0 && !excludes.includes('widget') && (
              <Dropdown
                value={[
                  formData.data.widget ||
                    widgets.find((w) => w.isDefault)?.value ||
                    WIDGET_UNDEFINED_KEY,
                ]}
                disabled={formData.builtin}
                dataKey="value"
                options={widgets}
                onChange={(v) => {
                  setData('widget', v[0] === WIDGET_UNDEFINED_KEY ? undefined : v[0])
                  commitNext()
                }}
                style={{ flex: 0.5 }}
              />
            )}
          </RowFieldGroup>
        </AttributeEditorField>
      )}
      {!excludes.includes('type') && uiType === 'select' && (
        <SwitchRow data-tooltip="Allow multiple values to be selected">
          <FieldLabel>Multi-select</FieldLabel>
          <InputSwitch
            checked={formData.data.type === 'list_of_strings'}
            disabled={formData.builtin || !isNew}
            onChange={(e) => {
              const checked = (e.target as HTMLInputElement).checked
              setFormData((d) => ({
                ...d,
                data: {
                  ...d.data,
                  type: checked ? 'list_of_strings' : 'string',
                  ...(checked ? {} : { minItems: undefined, maxItems: undefined }),
                },
              }))
              commitNext()
            }}
          />
        </SwitchRow>
      )}
      {!excludes.includes('type') && uiType === 'number' && (
        <SwitchRow>
          <FieldLabel>Decimal</FieldLabel>
          <InputSwitch
            checked={isDecimal}
            disabled={formData.builtin || !isNew}
            onChange={(e) => {
              const checked = (e.target as HTMLInputElement).checked
              setData('type', checked ? 'float' : 'integer')
              commitNext()
            }}
          />
        </SwitchRow>
      )}
      {dataFields.map((field) => {
        // skip if field is excluded; options have their own section
        if (excludes.includes(field) || field === 'enum') return null

        let fieldComp = null
        let fieldLabel: string = upperFirst(field)

        if (field === 'inherit') {
          fieldComp = customFields.inherit(formData.data[field], (value) => setData(field, value))
        } else if (field === 'default' && formData.data?.type === 'boolean') {
          fieldComp = customFields['booleanDefault'](formData.data[field] as boolean, (value) =>
            setData(field, value as AttributeData['default']),
          )
        } else if (['ge', 'gt', 'le', 'lt'].includes(field)) {
          // ignore gt and lt
          if (['gt', 'lt'].includes(field)) return null
          fieldComp = (
            <MinMaxField
              key={definitionKey}
              value={{
                ge: formData.data.ge ?? undefined,
                gt: formData.data.gt ?? undefined,
                le: formData.data.le ?? undefined,
                lt: formData.data.lt ?? undefined,
              }}
              isMin={field === 'ge'}
              isFloat={formData.data?.type === 'float'}
              onChange={(v) => {
                const geValue = v.ge !== undefined ? Number(v.ge) : undefined
                const leValue = v.le !== undefined ? Number(v.le) : undefined

                if (
                  // @ts-expect-error
                  (v.ge !== undefined && isNaN(geValue)) ||
                  // @ts-expect-error
                  (v.le !== undefined && isNaN(leValue))
                ) {
                  // Do not update the form if the value is not a valid number
                  return
                }

                setFormData((d) => ({ ...d, data: { ...d.data, ...v } }))
              }}
            />
          )

          // rewrite field to min or max for display label
          fieldLabel = field === 'ge' ? 'Min' : 'Max'
        } else {
          const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const strValue = e.target.value
            switch (field) {
              case 'minLength':
              case 'maxLength':
              case 'minItems':
              case 'maxItems': {
                const num = parseInt(strValue, 10)
                setData(field, isNaN(num) ? undefined : num)
                break
              }
              default:
                // For string fields ('description', 'regex') or 'any' type fields ('example', 'default')
                setData(field, strValue as AttributeData[typeof field])
                break
            }
          }

          fieldComp = (
            <InputText value={String(formData.data[field] ?? '')} onChange={handleInputChange} />
          )
        }

        return (
          <AttributeEditorField label={fieldLabel} key={field}>
            {fieldComp}
          </AttributeEditorField>
        )
      })}
      {children}
    </SectionFields>
  )

  return (
    <Sections onBlur={handleBlur}>
      {/* a single section needs no frame around it */}
      {showEnum || showAccess ? (
        <BorderedSection title="Settings" withPadding autoHeight>
          {settings}
        </BorderedSection>
      ) : (
        settings
      )}
      {showEnum && (
        <BorderedSection title="Options" withPadding autoHeight>
          {customFields.enum(formData.data.enum, (value) => setData('enum', value))}
        </BorderedSection>
      )}
      {renderAccess && showAccess && (
        <BorderedSection title="Access" withPadding autoHeight>
          {renderAccess({
            value: formData.access ?? {},
            onChange: (access) => {
              setTopLevelData('access', access)
              commitNext()
            },
          })}
        </BorderedSection>
      )}
      {error && <span className="form-error-text">{error}</span>}
    </Sections>
  )
}
