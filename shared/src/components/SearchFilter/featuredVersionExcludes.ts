import type { Filter } from '@ynput/ayon-react-components'
import { FEATURED_VERSION_TYPES } from '../FeaturedVersionOrder/FeaturedVersionOrderHelpers'

const FEATURED_VERSION_VALUES = FEATURED_VERSION_TYPES.map((type) => type.value)

// filter ids are the option's id with a unique suffix (buildFilterId)
const getOptionId = (filterId: string) => filterId.split('__')[0]

// 'version', or prefixed with its scope: 'version_version', 'entity_version'
const isVersionFilter = (id: string) => /^([a-z]+_)?version$/.test(getOptionId(id))

const hasFeaturedVersion = (filter?: Pick<Filter, 'id' | 'values'>): boolean =>
  !!filter &&
  isVersionFilter(filter.id) &&
  !!filter.values?.some((value) => FEATURED_VERSION_VALUES.includes(String(value.id)))

/**
 * The server can keep only the Latest, Latest Done or Hero versions, not leave them out.
 * A Version filter with one of them doesn't offer Excludes; version numbers can be excluded.
 */
export const disableFeaturedVersionExcludes = <T extends { id: string; allowExcludes?: boolean }>(
  options: T[],
  filters: Filter[],
): T[] =>
  options.map((option) =>
    isVersionFilter(option.id) &&
    // an excluding filter from a saved view can still be switched back
    filters.some((f) => getOptionId(f.id) === option.id && !f.inverted && hasFeaturedVersion(f))
      ? { ...option, allowExcludes: false }
      : option,
  )

/** Picking Latest, Latest Done or Hero in a filter that excludes version numbers turns Excludes off */
export const includePickedFeaturedVersions = (filters: Filter[], previous: Filter[]): Filter[] =>
  filters.map((filter) =>
    filter.inverted &&
    hasFeaturedVersion(filter) &&
    !hasFeaturedVersion(previous.find((f) => f.id === filter.id))
      ? { ...filter, inverted: false }
      : filter,
  )
