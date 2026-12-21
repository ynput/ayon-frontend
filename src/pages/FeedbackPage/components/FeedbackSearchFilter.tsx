import { useEffect, useMemo, useRef, useState } from 'react'
import {
  SearchFilter,
  Filter,
  Option,
  SearchFilterRef,
  getFilterFromId,
} from '@ynput/ayon-react-components'
import styled from 'styled-components'
import { useGetActivityUsersQuery, useGetProjectsCategoriesQuery } from '@shared/api'
import type { ActivityCategory, QueryFilter } from '@shared/api'
import {
  clientFiltersToFeedFilter,
  feedFilterToClientFilters,
} from '@shared/containers/Feed/helpers/feedFilterAdapter'
import { generateDateOptions } from '@shared/components/SearchFilter/filterDates'
import { useDateRangeFilter, CustomDateRangeDialog } from '@shared/components/SearchFilter'

const Wrapper = styled.div`
  flex: 1;
  min-width: 0;

  /* the filter bar spans the free toolbar width, buttons keep their natural size */
  & > div {
    width: 100%;
    max-width: unset;
  }

  &.disabled {
    opacity: 0.5;
    pointer-events: none;
  }
`

const ENTITY_TYPE_VALUES = [
  { id: 'task', label: 'Task', icon: 'check_circle' },
  { id: 'version', label: 'Version', icon: 'layers' },
  { id: 'folder', label: 'Folder', icon: 'folder' },
]

// skipped queries have no data: a fresh [] default would rebuild the options on every render
const EMPTY: never[] = []

interface FeedbackSearchFilterProps {
  filter: QueryFilter
  onChange: (filter: QueryFilter) => void
  projectNames: string[]
  isLoading?: boolean
}

const FeedbackSearchFilter = ({
  filter,
  onChange,
  projectNames,
  isLoading,
}: FeedbackSearchFilterProps) => {
  const skip = !projectNames.length
  const { data: users = EMPTY } = useGetActivityUsersQuery({ projects: projectNames }, { skip })
  const { data: projectsCategories, isLoading: isLoadingCategories } =
    useGetProjectsCategoriesQuery({ projects: projectNames }, { skip })

  // the studio view lists every category name once, whichever project it comes from
  const categories = useMemo(() => {
    const byName = new Map<string, ActivityCategory>()
    Object.values(projectsCategories || {}).forEach((list) =>
      list.forEach((c) => byName.has(c.name) || byName.set(c.name, c)),
    )
    return [...byName.values()]
  }, [projectsCategories])

  // a condition with no matching option is dropped and written back, so a saved chip needs
  // its option alive before the categories arrive
  const hasSavedCategory = (filter?.conditions || []).some(
    (c) => 'key' in c && c.key === 'category',
  )

  const options: Option[] = useMemo(() => {
    const boolean = (id: string, label: string, icon: string): Option => ({
      id,
      label,
      icon,
      type: 'boolean',
      singleSelect: true,
      values: [],
    })

    return [
      boolean('has_attachments', 'Attachments', 'attach_file'),
      boolean('in_review_session', 'Review session', 'subscriptions'),
      ...(categories.length || isLoadingCategories || hasSavedCategory
        ? [
            {
              id: 'category',
              label: 'Category',
              icon: 'label',
              type: 'list_of_strings' as const,
              operator: 'OR' as const,
              values: [
                { id: '__none__', label: 'No category', icon: 'crop_square' },
                ...categories.map((c) => ({
                  id: c.name,
                  label: c.name,
                  icon: 'crop_square',
                  color: c.color,
                })),
              ],
            },
          ]
        : []),
      {
        id: 'origin_type',
        label: 'Entity type',
        icon: 'category',
        type: 'list_of_strings' as const,
        operator: 'OR' as const,
        values: ENTITY_TYPE_VALUES,
      },
      {
        id: 'author',
        label: 'Author',
        icon: 'person',
        type: 'list_of_strings' as const,
        operator: 'OR' as const,
        values: users.map((u) => ({
          id: u.name,
          label: u.attrib?.fullName || u.name,
          img: `/api/users/${u.name}/avatar`,
        })),
      },
      {
        id: 'createdAt',
        label: 'Posted date',
        icon: 'calendar_today',
        type: 'datetime',
        values: generateDateOptions(),
      },
    ]
  }, [users, categories, isLoadingCategories, hasSavedCategory])

  const filters = useMemo(() => feedFilterToClientFilters(filter, options), [filter, options])

  const [localFilters, setLocalFilters] = useState<Filter[]>(filters)

  const dateRange = useDateRangeFilter()
  const searchFilterRef = useRef<SearchFilterRef>(null)

  // buildFilterId stamps a new suffix on every rebuild, so compare by the filter key only
  const filtersKey = JSON.stringify(filters.map((f) => ({ ...f, id: getFilterFromId(f.id) })))

  useEffect(() => {
    setLocalFilters(filters)
  }, [filtersKey])

  const handleFinish = (newFilters: Filter[]) => onChange(clientFiltersToFeedFilter(newFilters))

  const handleFilterChange = (newFilters: Filter[]) =>
    dateRange.wrapFilterChange(newFilters, localFilters, setLocalFilters)

  return (
    <Wrapper className={isLoading ? 'disabled' : undefined}>
      <SearchFilter
        ref={searchFilterRef}
        options={options}
        filters={localFilters}
        onChange={handleFilterChange}
        onFinish={handleFinish}
        enableGlobalSearch
        enableMultipleSameFilters={false}
        enableAutosuggestion
        pt={{
          searchBar: {
            onClickCapture: (e) => dateRange.handleSearchBarClickCapture(e, localFilters),
          },
          dropdown: {
            pt: {
              item: {
                onClick: (e) => dateRange.handleDropdownItemClick(e, localFilters, options),
              },
            },
          },
        }}
      />
      <CustomDateRangeDialog
        isOpen={!!dateRange.customRangeFilterId}
        header={
          options.find((o) => o.id === dateRange.customRangeFilterId?.split('__')[0])?.label ??
          'Custom range'
        }
        startDate={dateRange.customStartDate}
        endDate={dateRange.customEndDate}
        onStartDateChange={dateRange.setCustomStartDate}
        onEndDateChange={dateRange.setCustomEndDate}
        onApply={() =>
          dateRange.handleCustomRangeApply(localFilters, options, handleFinish, searchFilterRef)
        }
        onClose={dateRange.handleCustomRangeClose}
      />
    </Wrapper>
  )
}

export default FeedbackSearchFilter
