import { expect, test } from '@playwright/test'
import {
  getEnumIconVisual,
  getEnumOptionVisual,
  normalizeEnumItems,
} from '../../shared/src/util/attributeEnum'
import { getTableFieldOptions } from '../../shared/src/containers/ProjectTreeTable/utils/getTableFieldOptions'

test.describe('enum icon visual', () => {
  test('an IconModel is drawn by its type, never guessed from the text', () => {
    expect(getEnumIconVisual({ type: 'material-symbols', name: 'group', color: '#f00' })).toEqual({
      kind: 'icon',
      name: 'group',
      color: '#f00',
    })
    // a url model is an image even when it doesn't look like a url
    expect(getEnumIconVisual({ type: 'url', url: 'thumb.png' })).toEqual({
      kind: 'image',
      src: 'thumb.png',
      shape: 'square',
    })
    // a material name that looks like a path stays an icon
    expect(getEnumIconVisual({ type: 'material-symbols', name: '/star' })).toMatchObject({
      kind: 'icon',
      name: '/star',
    })
  })

  test('plain strings are icon names, url strings fall back to square images', () => {
    expect(getEnumIconVisual('star')).toEqual({ kind: 'icon', name: 'star' })
    expect(getEnumIconVisual('/api/users/x/avatar')).toEqual({
      kind: 'image',
      src: '/api/users/x/avatar',
      shape: 'square',
    })
  })

  test('missing and unresolved icons draw nothing', () => {
    expect(getEnumIconVisual(undefined)).toBeUndefined()
    expect(getEnumIconVisual(null)).toBeUndefined()
    expect(getEnumIconVisual('')).toBeUndefined()
    expect(getEnumIconVisual('{addon_url}/icons/a.png')).toBeUndefined()
    expect(getEnumIconVisual({ type: 'url', url: '{addon_url}/icons/a.png' })).toBeUndefined()
    expect(getEnumIconVisual({ type: 'url', url: null })).toBeUndefined()
    expect(getEnumIconVisual({ type: 'material-symbols', name: null })).toBeUndefined()
  })

  test('option props split icon names and image urls, item color wins', () => {
    expect(
      getEnumOptionVisual({ icon: { type: 'material-symbols', name: 'star', color: '#f00' } }),
    ).toEqual({ icon: 'star', img: undefined, color: '#f00' })
    expect(
      getEnumOptionVisual({
        icon: { type: 'material-symbols', name: 'star', color: '#f00' },
        color: '#0f0',
      }),
    ).toMatchObject({ color: '#0f0' })
    expect(getEnumOptionVisual({ icon: { type: 'url', url: '/a.png' } })).toEqual({
      icon: undefined,
      img: '/a.png',
      color: undefined,
    })
  })
})

test.describe('normalizeEnumItems', () => {
  const items = [
    {
      value: 'alice',
      label: 'Alice',
      icon: { type: 'url' as const, url: '/api/users/alice/avatar' },
    },
    { value: 'team:fx', label: 'FX', icon: { type: 'material-symbols' as const, name: 'group' } },
    { value: 'none', label: 'None' },
  ]

  test('users resolver images are circles, teams keep their icon', () => {
    const [alice, team, none] = normalizeEnumItems(items, 'users')
    expect(getEnumIconVisual(alice.icon)).toMatchObject({ kind: 'image', shape: 'circle' })
    expect(getEnumIconVisual(team.icon)).toMatchObject({ kind: 'icon', name: 'group' })
    expect(none.icon).toBeUndefined()
  })

  test('other resolvers keep the items as they are', () => {
    expect(normalizeEnumItems(items, 'projects')).toBe(items)
    expect(normalizeEnumItems(items)).toBe(items)
  })
})

test('assignee options carry a circle avatar image', () => {
  const [option] = getTableFieldOptions({
    users: [{ name: 'jo hn', fullName: 'John' }],
    statuses: [],
    folderTypes: [],
    taskTypes: [],
    productTypes: [],
    tags: [],
    scopes: [],
  }).assignee
  expect(getEnumIconVisual(option.icon)).toEqual({
    kind: 'image',
    src: '/api/users/jo%20hn/avatar',
    shape: 'circle',
  })
})
