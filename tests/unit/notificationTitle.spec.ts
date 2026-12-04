import { expect, test } from '@playwright/test'
import { getNotificationTitle } from '../../src/context/notifications/notificationTitle'

const folder = { type: 'folder', name: 'sh010', label: null }

test('a task is shown under its folder and project', () => {
  const task = { type: 'task', name: 'compositing' }
  expect(getNotificationTitle('demo', task, [folder])).toBe('demo · sh010 / compositing')
})

test('a version is shown with its product', () => {
  const product = { type: 'product', name: 'renderMain' }
  const version = { type: 'version', name: 'v002' }
  expect(getNotificationTitle('demo', version, [folder, product])).toBe(
    'demo · sh010 / renderMain v002',
  )
})

test('labels win over names', () => {
  const asset = { type: 'folder', name: 'cthulhu', label: 'Cthulhu' }
  expect(getNotificationTitle('demo', asset)).toBe('demo · Cthulhu')
})

test('an older server gives no place', () => {
  expect(getNotificationTitle('demo')).toBe('demo')
  expect(getNotificationTitle()).toBe('New AYON message')
})
