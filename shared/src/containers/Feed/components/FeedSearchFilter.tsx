import { forwardRef, useEffect, useMemo, useRef, useState } from 'react'
import {
  SearchFilter,
  Filter,
  Option,
  SearchFilterQuickAction,
  SearchFilterRef,
} from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { QueryFilter, ActivityCategory, ChecklistCount } from '@shared/api'
import { ActivityUser } from '../helpers/groupMinorActivities'
import { feedFilterToClientFilters, clientFiltersToFeedFilter } from '../helpers/feedFilterAdapter'
import {
  ANY_REVIEW_SESSION,
  NO_REVIEW_SESSION,
  REVIEW_SESSION_FILTER_KEY,
} from '../helpers/reviewSessionFilter'
import { generateDateOptions } from '@shared/components/SearchFilter/filterDates'
import { useDateRangeFilter } from '@shared/components/SearchFilter/useDateRangeFilter'
import { CustomDateRangeDialog } from '@shared/components/SearchFilter/CustomDateRangeDialog'

const Wrapper = styled.div`
  padding: 0 8px;
  z-index: 10;
  position: relative;

  &.loading {
    opacity: 0.5;
    pointer-events: none;
  }
`

interface FeedSearchFilterProps {
  feedFilter: QueryFilter
  setFeedFilter: (filter: QueryFilter) => void
  users: ActivityUser[]
  categories: ActivityCategory[]
  /** the feed has activity of related entities, like a folder's versions */
  supportsRelated: boolean
  supportsReviewSession: boolean
  /** the open review session, for "This review session" */
  reviewSessionId?: string
  isLoading?: boolean
  checklistCount?: ChecklistCount | undefined
  onSearchTextChange?: (text: string) => void
  /** the Comments and Checklists toggles next to the bar, for a feed without a header */
  showQuickFilters?: boolean
}

const FeedSearchFilter = forwardRef<SearchFilterRef, FeedSearchFilterProps>(
  ({
    feedFilter,
    setFeedFilter,
    users,
    categories,
    supportsRelated,
    supportsReviewSession,
    reviewSessionId,
    isLoading,
    checklistCount,
    onSearchTextChange,
    showQuickFilters,
  }) => {
    const options: Option[] = useMemo(() => {
      // no values -> ARC adds it in one click (select "Yes"), no value-panel prompt
      const boolean = (id: string, label: string, icon: string): Option => ({
        id,
        label,
        icon,
        type: 'boolean',
        singleSelect: true,
        values: [],
      })

      const opts: Option[] = [
        boolean('comments', 'Comments', 'chat'),
        boolean('versions', 'Versions', 'layers'),
        boolean('updates', 'Updates', 'arrow_circle_right'),
        boolean('checklists', 'Checklists', 'check_circle'),
        boolean('has_attachments', 'Attachments', 'attach_file'),
        {
          // how an activity belongs to the feed's entities. reference_type is the backend's name
          id: 'reference_type',
          label: 'Reason',
          icon: 'conversion_path',
          type: 'list_of_strings' as const,
          operator: 'OR' as const,
          // no icons: the compact chip shows only the icon of a value that has one
          values: [
            { id: 'origin', label: 'Made here' },
            ...(supportsRelated ? [{ id: 'relation', label: 'Related' }] : []),
            { id: 'mention', label: 'Mentioned' },
          ],
        },
        ...(supportsReviewSession
          ? [
              {
                id: REVIEW_SESSION_FILTER_KEY,
                label: 'Review session',
                icon: 'subscriptions',
                type: 'list_of_strings' as const,
                singleSelect: true,
                // no icons: the compact chip shows only the icon of a value that has one
                values: [
                  { id: ANY_REVIEW_SESSION, label: 'Any review session' },
                  ...(reviewSessionId
                    ? [{ id: reviewSessionId, label: 'This review session' }]
                    : []),
                  { id: NO_REVIEW_SESSION, label: 'No review session' },
                ],
              },
            ]
          : []),
        ...(categories.length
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
          id: 'author',
          label: 'User',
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

      return opts
    }, [users, categories, supportsRelated, supportsReviewSession, reviewSessionId])

    let checklistsLabel: string = ''
    if (checklistCount?.total && checklistCount.total > 0) {
      checklistsLabel = `${checklistCount.checked}/${checklistCount.total}`
    }

    const quickActions: SearchFilterQuickAction[] = useMemo(
      () => ['comments', { id: 'checklists', label: checklistsLabel, tooltip: 'Checklists' }],
      [checklistsLabel],
    )

    const filters = useMemo(
      () => feedFilterToClientFilters(feedFilter, options),
      [feedFilter, options],
    )

    const [localFilters, setLocalFilters] = useState<Filter[]>(filters)

    const dateRange = useDateRangeFilter()

    const searchFilterRef = useRef<SearchFilterRef>(null)

    useEffect(() => {
      setLocalFilters(filters)
    }, [JSON.stringify(filters)])

    // close the search filter when clicking outside of it
    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        const filterContainer = searchFilterRef.current?.getContainerElement()
        // if the click is outside the search filter container, close it
        if (filterContainer && !filterContainer.contains(event.target as Node)) {
          searchFilterRef.current?.close()
        }
      }

      document.addEventListener('mousedown', handleClickOutside)
      return () => {
        document.removeEventListener('mousedown', handleClickOutside)
      }
    }, [searchFilterRef])

    const handleFinish = (newFilters: Filter[]) => {
      setFeedFilter(clientFiltersToFeedFilter(newFilters))
      onSearchTextChange?.('')
    }

    const handleFilterChange = (newFilters: Filter[]) => {
      dateRange.wrapFilterChange(newFilters, localFilters, setLocalFilters)
    }

    const handleLiveSearch = (value: string, filter: string | null) => {
      // only for root level searching
      if (!!filter) return
      onSearchTextChange?.(value)
    }

    return (
      <Wrapper className={isLoading ? 'loading' : undefined}>
        <SearchFilter
          ref={searchFilterRef}
          compact
          options={options}
          filters={localFilters}
          onChange={handleFilterChange}
          onFinish={handleFinish}
          enableGlobalSearch
          enableMultipleSameFilters={false}
          enableAutosuggestion={false}
          onSearchChange={handleLiveSearch}
          quickActions={showQuickFilters ? quickActions : undefined}
          placeholder="Search and filter feed..."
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
  },
)

FeedSearchFilter.displayName = 'FeedSearchFilter'

export default FeedSearchFilter
