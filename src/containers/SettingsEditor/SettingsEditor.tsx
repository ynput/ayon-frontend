import Form, { type FormProps } from '@rjsf/core'
import type { RegistryWidgetsType, RJSFSchema, UiSchema } from '@rjsf/utils'

import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react'

import { CheckboxWidget } from './Widgets/CheckboxWidget'
import FieldTemplate from './FormTemplates/FieldTemplate'
import ObjectFieldTemplate from './FormTemplates/ObjectFieldTemplate'
import ArrayFieldTemplate from './FormTemplates/ArrayFieldTemplate'
import './SettingsEditor.sass'
import { TextWidget } from './Widgets/TextWidget'
import { SelectWidget } from './Widgets/SelectWidget'
import { DateTimeWidget } from './Widgets/DateTimeWidget'
import { FormWrapper } from './SettingsEditor.styled'
import { useSchemaValidator } from './schemaValidator'

// in `root`: with several addons shown, their forms have the same field ids
const waitForElm = (selector: string, root: Document | HTMLElement = document, timeout = 3000) => {
  return new Promise<Element>((resolve, reject) => {
    const existing = root.querySelector(selector)
    if (existing) return resolve(existing)

    const observer = new MutationObserver(() => {
      const element = root.querySelector(selector)
      if (!element) return
      observer.disconnect()
      resolve(element)
    })

    observer.observe(root === document ? document.body : root, {
      childList: true,
      subtree: true,
    })

    setTimeout(() => {
      observer.disconnect()
      reject(new Error(`Element with selector "${selector}" did not appear within ${timeout}ms`))
    }, timeout)
  })
}

const widgets = {
  TextWidget,
  SelectWidget,
  CheckboxWidget,
  DateTimeWidget,
}

const templates = {
  FieldTemplate,
  ArrayFieldTemplate,
  ObjectFieldTemplate,
} as unknown as FormProps['templates']

// Just close the top-level object to a simple div
const uiSchema: UiSchema = {
  'ui:FieldTemplate': (props: { children?: ReactNode }) => (
    <div className="form-root-field">{props.children}</div>
  ),
}

interface Override {
  path?: string[]
  type?: 'array' | 'branch' | 'leaf'
  level?: string
  inGroup?: any
  value?: any
  originalValue?: any
}

const buildOverrides = (formData: any, saveOriginalValue = false) => {
  const result: Record<string, Override> = {}

  const crawl = (obj: any, path: string[] = []) => {
    for (const key in obj) {
      const value = obj[key]
      const newPath = path.concat(key)
      const objId = `root_${newPath.join('_')}`
      if (typeof value === 'object') {
        result[objId] = {
          path: newPath,
          type: Array.isArray(value) ? 'array' : 'branch',
          //level: 'default',
        }
        crawl(value, newPath)
      } else {
        result[objId] = {
          path: newPath,
          type: 'leaf',
          //level: 'default',
          value: value,
        }
        if (saveOriginalValue) {
          result[objId].originalValue = value
        }
      }
    }
  }

  crawl(formData)
  return result
}

const noop = () => {}

interface SettingsEditorProps {
  /** JSON schema of the form */
  schema: any
  formData: any
  onChange: (formData: any) => void
  originalData?: any
  overrides?: Record<string, any>
  breadcrumbs?: string[]
  scrollRequest?: any
  onSetBreadcrumbs?: (breadcrumbs: string[]) => void
  onSetChangedKeys?: (...args: any[]) => void
  level?: string
  changedKeys?: (string | number)[][]
  context?: Record<string, any>
}

const SettingsEditor = ({
  schema,
  originalData,
  formData,
  onChange,
  overrides,
  breadcrumbs,
  scrollRequest,
  onSetBreadcrumbs,
  onSetChangedKeys,
  level,
  changedKeys,
  context,
}: SettingsEditorProps) => {
  const [localBreadcrumbs, setLocalBreadcrumbs] = useState<string[]>([])
  const formWrapperRef = useRef<HTMLDivElement>(null)
  const validator = useSchemaValidator(schema)

  const originalOverrides = useMemo(() => {
    const result = buildOverrides(originalData, true)
    for (const key in overrides) {
      if (!(key in result)) result[key] = {}
      result[key].level = overrides[key].level
      result[key].inGroup = overrides[key].inGroup
    }
    return result
  }, [originalData, overrides])

  const formContext = useMemo(() => {
    if (!schema) return {}
    const formOverrides = buildOverrides(formData)

    for (const key in formOverrides) {
      if (overrides && key in overrides) {
        if (!formOverrides[key]) formOverrides[key] = {}
        formOverrides[key].level = overrides[key]?.level || 'default'
        formOverrides[key].inGroup = overrides[key]?.inGroup || false
      }
      if (formOverrides[key].type === 'leaf') {
        formOverrides[key].originalValue = originalOverrides[key]?.originalValue
      }
    }

    return {
      overrides: formOverrides,
      changedKeys: changedKeys || [],
      level: level || 'studio',
    }
  }, [schema, formData, overrides, level, changedKeys])

  // we need to add the props.context to form context independently
  // otherwise it breaks memoized overrides
  //

  const setBc = (bc: string[]) => {
    if (breadcrumbs === undefined) {
      //console.log('setlocalBreadcrumbs', bc)
      setLocalBreadcrumbs(bc)
    }
    if (onSetBreadcrumbs) onSetBreadcrumbs(bc)
  }

  const totallyRealBreadcrumbs = breadcrumbs === undefined ? localBreadcrumbs : breadcrumbs
  const currentId = totallyRealBreadcrumbs?.length ? `root_${totallyRealBreadcrumbs.join('_')}` : ''

  useEffect(() => {
    if (!currentId) return
    const wrapper = document.getElementById('settings-scroll-panel')
    if (!wrapper) return

    waitForElm(`[data-fieldid='${currentId}']`, formWrapperRef.current || document).then((el) => {
      const rect = el.getBoundingClientRect()
      const wrapperRect = wrapper.getBoundingClientRect()
      if (rect.top > wrapperRect.top && rect.top < wrapperRect.bottom) return
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    })
  }, [currentId, scrollRequest])

  if (!schema || !validator) {
    // TODO: maybe a spinner or something?
    return <div></div>
  }

  const fullContext = {
    ...context,
    ...formContext,
    onSetChangedKeys: onSetChangedKeys || noop,
    onSetBreadcrumbs: setBc,
    breadcrumbs: totallyRealBreadcrumbs,
    currentId: currentId,
  }

  // console.log('context? ', fullContext)
  // console.log('schema? ', schema)

  return (
    <FormWrapper $currentSelection={currentId} ref={formWrapperRef}>
      <Form
        schema={schema as RJSFSchema}
        uiSchema={uiSchema}
        formData={formData}
        formContext={fullContext}
        widgets={widgets as unknown as RegistryWidgetsType}
        onChange={(evt) => onChange(evt.formData)}
        templates={templates}
        onError={(evt) => console.log('Form contains errors:', evt)}
        validator={validator}
      >
        <div />
      </Form>
    </FormWrapper>
  )
}

export default SettingsEditor
