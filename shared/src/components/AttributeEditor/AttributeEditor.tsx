import { FC, useEffect, useState } from 'react'
import { SaveButton, Spacer, Dialog, Button } from '@ynput/ayon-react-components'
import type { AttributeData } from '@shared/api'
import {
  AttributeEditorForm,
  AttributeEditorFormProps,
  AttributeEditorExcludes,
  AttributeForm,
  toAttributeName,
  validateAttributeName,
} from './AttributeEditorForm'

const initFormData: AttributeForm = {
  name: '',
  scope: ['folder', 'task'],
  builtin: false,
  position: 0,
  data: {
    type: 'string',
    title: '',
    description: '',
    example: '',
    default: undefined,
    enum: undefined,
    enumResolver: undefined,
    enumResolverSettings: undefined,
    widget: undefined,
    minLength: undefined,
    maxLength: undefined,
    regex: '',
    minItems: undefined,
    maxItems: undefined,
    ge: undefined,
    gt: undefined,
    le: undefined,
    lt: undefined,
  },
}

/** a new definition: the defaults without the excluded fields, merged with `data` */
export const buildInitAttributeForm = (
  excludes: AttributeEditorExcludes,
  data?: Partial<AttributeForm>,
): AttributeForm => {
  // Create a deep clone of init form data
  const formData = JSON.parse(JSON.stringify(initFormData)) as AttributeForm

  // Filter out top-level excludes if not in required
  const required = ['name']
  Object.keys(formData).forEach((key) => {
    if (
      !required.includes(key) &&
      excludes.includes(key as keyof Omit<AttributeForm, 'data'>) &&
      key !== 'data'
    ) {
      delete formData[key as keyof AttributeForm]
    }
  })

  // Filter out data field excludes if not in in required
  const requiredData = ['title']
  Object.keys(formData.data).forEach((key) => {
    if (!requiredData.includes(key) && excludes.includes(key as keyof AttributeData)) {
      delete formData.data[key as keyof AttributeData]
    }
  })

  // Merge with provided data if any
  if (data) {
    Object.keys(data).forEach((key) => {
      const typedKey = key as keyof AttributeForm

      if (typedKey === 'data' && data.data) {
        // Deep merge of data fields
        formData.data = { ...formData.data, ...data.data }
      } else if (data[typedKey] !== undefined) {
        // @ts-ignore - We know these properties exist
        formData[typedKey] = data[typedKey]
      }
    })
  }

  return formData
}

export interface AttributeEditorProps
  extends Pick<
    AttributeEditorFormProps,
    'scopeOptions' | 'formatName' | 'renderAccess' | 'children'
  > {
  attribute: AttributeForm | null
  defaultData?: Partial<AttributeForm>
  existingNames: string[]
  error?: string
  isUpdating?: boolean
  excludes?: AttributeEditorExcludes
  /** names the host's server accepts; core attribute names by default */
  nameRegex?: RegExp
  onHide: () => void
  onEdit: (attribute: AttributeForm) => void
  onDelete?: () => void
  /** label of the submit button for a new attribute, e.g. when submitting only adds it to an unsaved list */
  createLabel?: string
}

export const AttributeEditor: FC<AttributeEditorProps> = ({
  attribute,
  defaultData,
  existingNames,
  error = '',
  isUpdating,
  excludes = [],
  nameRegex,
  onHide,
  onEdit,
  onDelete,
  createLabel = 'Create attribute',
  formatName = toAttributeName,
  ...formProps
}) => {
  const [formData, setFormData] = useState<AttributeForm>(() => {
    if (attribute) return attribute
    const title = defaultData?.data?.title
    return buildInitAttributeForm(excludes, {
      position: existingNames.length,
      ...defaultData,
      name: defaultData?.name || (title ? formatName(title) : ''),
    })
  })

  useEffect(() => {
    if (attribute) setFormData(attribute)
  }, [attribute])

  const isNew = !attribute
  const internalError = isNew ? validateAttributeName(formData.name, existingNames, nameRegex) : ''

  const handleSubmit = () => onEdit(formData)

  const footer = (
    <div style={{ display: 'flex', width: '100%', flexDirection: 'row' }}>
      {onDelete && attribute && (
        <Button
          variant="danger"
          label={'Delete attribute'}
          icon={'delete'}
          disabled={isUpdating}
          onClick={onDelete}
        />
      )}
      <Spacer />
      <SaveButton
        label={isNew ? createLabel : 'Save attribute'}
        icon={'check'}
        disabled={!!internalError}
        active={!internalError}
        saving={isUpdating}
        onClick={handleSubmit}
      />
    </div>
  )

  return (
    <Dialog
      header={formData.data?.title || formData.name || 'New attribute'}
      footer={footer}
      onClose={onHide}
      isOpen={true}
      style={{ width: 600, zIndex: 999 }}
      size="full"
      enableBackdropClose={false}
      onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !internalError) {
          e.preventDefault()
          handleSubmit()
        }
      }}
    >
      <AttributeEditorForm
        {...formProps}
        value={formData}
        onChange={setFormData}
        isNew={isNew}
        excludes={excludes}
        formatName={formatName}
        error={internalError || error}
      />
    </Dialog>
  )
}
