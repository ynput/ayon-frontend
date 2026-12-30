import { expect, test } from '@playwright/test'
import { fromOldUsersTableState } from '../../src/pages/SettingsPage/UsersSettings/legacyTableState'

// The Users table was a primereact DataTable: its saved widths, order and sort are taken over once.

test('the sort, order and widths of the old table', () => {
  const columnOrder = ['attrib.email', 'name', 'attrib.fullName', 'accessLevel']
  expect(
    fromOldUsersTableState({
      sortField: 'inviteSentAt',
      sortOrder: -1,
      columnOrder: [...columnOrder, 'defaultAccessGroups', 'hasPassword', 'active', 'inviteSentAt'],
      columnWidths: '300,200,180,120,190,120,80,210',
    }),
  ).toEqual({
    sorting: [{ id: 'invitation', desc: true }],
    order: [
      'email',
      'name',
      'fullName',
      'accessLevel',
      'defaultAccessGroups',
      'hasPassword',
      'active',
      'invitation',
    ],
    sizing: {
      email: 300,
      name: 200,
      fullName: 180,
      accessLevel: 120,
      defaultAccessGroups: 190,
      hasPassword: 120,
      active: 80,
      invitation: 210,
    },
  })
})

test('widths without an order are those of the default columns, with or without licenses', () => {
  const withLicense = fromOldUsersTableState({ columnWidths: '1,2,3,4,5,6,7,8,9' })
  expect(withLicense.sizing).toMatchObject({ email: 3, userPool: 4, accessLevel: 5, invitation: 9 })
  const without = fromOldUsersTableState({ columnOrder: null, columnWidths: '1,2,3,4,5,6,7,8' })
  expect(without.sizing).toMatchObject({ email: 3, accessLevel: 4, invitation: 8 })
  expect(without.sizing).not.toHaveProperty('userPool')
})

test('what does not fit the columns is left out', () => {
  expect(fromOldUsersTableState({})).toEqual({})
  expect(fromOldUsersTableState({ sortField: 'name', sortOrder: 0 })).toEqual({})
  expect(fromOldUsersTableState({ sortField: 'gone', sortOrder: 1 })).toEqual({})
  expect(fromOldUsersTableState({ columnWidths: '100,200' })).toEqual({})
  expect(fromOldUsersTableState({ columnWidths: '0,0,0,0,0,0,0,0' })).toEqual({})
})
