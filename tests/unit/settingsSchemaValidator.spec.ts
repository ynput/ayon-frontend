import { expect, test } from '@playwright/test'
import { hasAlternatives } from '../../src/containers/SettingsEditor/schemaValidator'

// ajv only loads for a settings schema that offers alternatives, to find the one the data matches

test('a schema of plain fields needs no validator', () => {
  expect(
    hasAlternatives({
      type: 'object',
      properties: { name: { type: 'string', enum: ['a', 'b'] }, sizes: { items: { $ref: '#/x' } } },
      definitions: { x: { type: 'object', allOf: [{ $ref: '#/definitions/y' }] } },
    }),
  ).toBe(false)
  expect(hasAlternatives(undefined)).toBe(false)
})

test('a field with alternatives needs one, wherever it is', () => {
  const union = { anyOf: [{ type: 'integer' }, { type: 'string' }] }
  expect(hasAlternatives({ properties: { size: union } })).toBe(true)
  expect(hasAlternatives({ definitions: { x: { properties: { list: { items: union } } } } })).toBe(
    true,
  )
  expect(hasAlternatives({ if: { properties: {} }, then: {} })).toBe(true)
})
