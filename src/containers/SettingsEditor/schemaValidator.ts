import { useEffect, useMemo, useState } from 'react'
import type { ValidatorType } from '@rjsf/utils'

// The server validates settings. The form has no submit button and no live validation, so it only
// asks its validator which alternative of a schema the data matches.
const acceptAll: ValidatorType = {
  validateFormData: () => ({ errors: [], errorSchema: {} }),
  toErrorList: () => [],
  rawValidation: () => ({}),
  isValid: () => true,
}

const ALTERNATIVES = ['anyOf', 'oneOf', 'if', 'dependencies']

export const hasAlternatives = (schema: unknown): boolean =>
  !!schema &&
  typeof schema === 'object' &&
  Object.entries(schema).some(
    ([key, value]) => ALTERNATIVES.includes(key) || hasAlternatives(value),
  )

/**
 * The validator for a settings form. ajv only loads for a schema that needs one, which AYON's
 * settings rarely do (a field with a Union type). Undefined while it loads.
 */
export const useSchemaValidator = (schema: unknown): ValidatorType | undefined => {
  const needsAjv = useMemo(() => hasAlternatives(schema), [schema])
  const [ajvValidator, setAjvValidator] = useState<ValidatorType>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    if (needsAjv)
      import('@rjsf/validator-ajv8').then((module) => setAjvValidator(module.default), setError)
  }, [needsAjv])

  // the error page, like any other part that fails to download
  if (error) throw error
  return needsAjv ? ajvValidator : acceptAll
}
