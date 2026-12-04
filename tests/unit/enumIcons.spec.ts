import { expect, test } from '@playwright/test'
import {
  getEnumIconName,
  getEnumIconVisual,
  normalizeEnumItems,
  userAvatarIcon,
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
      round: false,
    })
    // a material name that looks like a path stays an icon
    expect(getEnumIconVisual({ type: 'material-symbols', name: '/star' })).toEqual({
      kind: 'icon',
      name: '/star',
      color: undefined,
    })
  })

  test('url images are square unless the source marks them as people', () => {
    const thumbnail = { type: 'url' as const, url: '/api/projects/p/thumbnail' }
    expect(getEnumIconVisual(thumbnail)).toMatchObject({ round: false })
    // "avatar" in a url alone doesn't make it round
    expect(getEnumIconVisual({ type: 'url', url: '/api/users/x/avatar' })).toMatchObject({
      round: false,
    })
    expect(getEnumIconVisual(userAvatarIcon('x'))).toMatchObject({ kind: 'image', round: true })
  })

  test('plain strings are icon names, url strings fall back to images', () => {
    expect(getEnumIconVisual('star')).toEqual({ kind: 'icon', name: 'star' })
    expect(getEnumIconVisual('https://example.com/a.png')).toEqual({
      kind: 'image',
      src: 'https://example.com/a.png',
      round: false,
    })
    expect(getEnumIconVisual('/api/users/x/avatar')).toMatchObject({ kind: 'image', round: true })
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

  test('string-only props get the icon name, images give none', () => {
    expect(getEnumIconName('star')).toBe('star')
    expect(getEnumIconName({ type: 'material-symbols', name: 'group' })).toBe('group')
    expect(getEnumIconName({ type: 'url', url: '/a.png' })).toBeUndefined()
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

  test('users resolver images are round, teams keep their icon', () => {
    const [alice, team, none] = normalizeEnumItems(items, 'users')
    expect(getEnumIconVisual(alice.icon)).toMatchObject({ kind: 'image', round: true })
    expect(getEnumIconVisual(team.icon)).toEqual({ kind: 'icon', name: 'group', color: undefined })
    expect(none.icon).toBeUndefined()
  })

  test('other resolvers keep the items as they are', () => {
    expect(normalizeEnumItems(items, 'projects')).toBe(items)
    expect(normalizeEnumItems(items)).toBe(items)
  })
})

test('assignee options carry a round avatar image', () => {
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
    round: true,
  })
})
