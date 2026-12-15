import { Filter, getFilterFromId, Option } from '@ynput/ayon-react-components'
import { matchSearchQuery, parseSearchQuery } from '@shared/util/searchTerms'

// enumValues: the values of the attribute's enum items, when it has a fixed list
export type EnumFilterOption = Option & { enumValues?: string[] }

const matchesText = (value: { id: string; label?: string }, text: string) => {
  const groups = parseSearchQuery(text)
  return (
    matchSearchQuery(value.label ?? '', groups).passed || matchSearchQuery(value.id, groups).passed
  )
}

// The server only sees stored enum values, never their labels, so text typed into an enum filter
// is replaced by the enum items it matches. Text that matches nothing is kept as typed.
export const resolveEnumCustomValues = (filters: Filter[], options: EnumFilterOption[]) =>
  filters.map((filter) => {
    if (!filter.values?.some((v) => v.isCustom)) return filter
    const option = options.find((o) => o.id === getFilterFromId(filter.id))
    const enumItems = option?.values?.filter((v) => option.enumValues?.includes(v.id))
    if (!enumItems?.length) return filter

    const values = filter.values.flatMap((value) => {
      if (!value.isCustom) return [value]
      const matches = enumItems.filter((item) => matchesText(item, value.id))
      return matches.length ? matches : [value]
    })
    const unique = Array.from(new Map(values.map((v) => [v.id, v])).values())
    return { ...filter, values: unique }
  })
