import { expect, test } from '@playwright/test'
import { isEntityAttribLocked } from '../../shared/src/util/entityAttribReadOnly'

test.describe('isEntityAttribLocked', () => {
  test('locks a version built-in attribute', () => {
    expect(isEntityAttribLocked('version', { name: 'frameStart', builtin: true })).toBe(true)
    expect(isEntityAttribLocked('version', { name: 'comment', builtin: true })).toBe(true)
  })

  test('keeps the version description editable', () => {
    expect(isEntityAttribLocked('version', { name: 'description', builtin: true })).toBe(false)
  })

  test('keeps custom version attributes and other entities editable', () => {
    expect(isEntityAttribLocked('version', { name: 'myAttrib', builtin: false })).toBe(false)
    expect(isEntityAttribLocked('product', { name: 'frameStart', builtin: true })).toBe(false)
    expect(isEntityAttribLocked('version', undefined)).toBe(false)
  })
})
