import { expect, test } from '@playwright/test'
import { buildSortMenuItem, matchSortOptions } from '../../shared/src/components/Menu/sortMenuItem'

const options = [{ id: 'label', label: 'Name', desc: false }]
const sections = [
  {
    id: 'folder-attributes',
    label: 'Folder attributes',
    icon: 'text_fields',
    options: [
      { id: 'attrib.cutOrder', label: 'Cut order', desc: false },
      { id: 'attrib.priority', label: 'Priority', desc: false },
    ],
  },
]
const searchItem = { id: 'sort-search', node: 'search row' }
const build = (
  sort = { by: 'label', desc: false },
  onChange: (sort: any) => void = () => {},
  search?: any,
) => buildSortMenuItem({ options, sections, sort, onChange, search })

test('the fields come first, then a divider and a submenu per section', () => {
  const items = build().items!
  expect(items.map((item) => item.id)).toEqual([
    'sort-reverse',
    'divider',
    'sort-label',
    'divider',
    'sort-folder-attributes',
  ])
  const section = items[4]
  expect(section.label).toBe('Folder attributes')
  expect(section.items!.map((item) => item.id)).toEqual([
    'sort-attrib.cutOrder',
    'sort-attrib.priority',
  ])
  expect(section.highlighted).toBe(false)
})

test('the section holding the current sort is highlighted and its option selected', () => {
  const section = build({ by: 'attrib.cutOrder', desc: false }).items![4]
  expect(section.highlighted).toBe(true)
  expect(section.items![0].selected).toBe(true)
})

test('the search row is the first row until something is typed', () => {
  const items = build(undefined, undefined, { item: searchItem, matches: undefined }).items!
  expect(items[0]).toBe(searchItem)
  expect(items[1].id).toBe('sort-reverse')
})

test('every typed word is in "<section> / <label>"', () => {
  const ids = (search: string) =>
    matchSortOptions(options, sections, search)?.map(({ option }) => option.id)
  expect(ids('')).toBeUndefined()
  expect(ids('  ')).toBeUndefined()
  expect(ids('CUT')).toEqual(['attrib.cutOrder'])
  expect(ids('folder or')).toEqual(['attrib.cutOrder', 'attrib.priority'])
  expect(ids('name')).toEqual(['label'])
  expect(ids('folder name')).toEqual([])
})

test('while searching only the search row and the matches are listed, with their section', () => {
  let picked: unknown
  const matches = matchSortOptions(options, sections, 'cut')
  const items = build(undefined, (sort) => (picked = sort), { item: searchItem, matches }).items!
  expect(items).toHaveLength(2)
  expect(items[0]).toBe(searchItem)
  expect(items[1].id).toBe('sort-attrib.cutOrder')
  expect(items[1].label).toEqual(['Cut order', 'Folder attributes'])
  items[1].onClick!({} as any)
  expect(picked).toEqual({ by: 'attrib.cutOrder', desc: false })
})

test('nothing matching leaves a row that does not close the menu', () => {
  const items = build(undefined, undefined, { item: searchItem, matches: [] }).items!
  expect(items[1]).toMatchObject({
    label: 'No matching options',
    disabled: true,
    disableClose: true,
  })
})

test('without sections the menu is as before', () => {
  const items = buildSortMenuItem({
    options,
    sort: { by: 'label', desc: true },
    onChange: () => {},
  }).items!
  expect(items.map((item) => item.id)).toEqual(['sort-reverse', 'divider', 'sort-label', 'divider'])
  expect(items[0].label).toBe('Sort ascending')
})
