import {
  BuildFilterOptions,
  useBuildFilterOptions,
  ScopeWithFilterTypes,
  resolveEnumCustomValues,
  AdvancedFilterDropdownButton,
  AdvancedFilterBarButton,
  AdvancedFilterSlot,
  useAdvancedFilterInSearchBar,
  disableFeaturedVersionExcludes,
  includePickedFeaturedVersions,
  normalizeVersionNumbers,
} from '@shared/components'
import { FC, useMemo, useState, useEffect, useRef } from 'react'
import {
  Filter,
  Icon,
  SearchFilter,
  SearchFilterProps,
  SearchFilterRef,
  SEARCH_FILTER_ID,
  buildFilterId,
} from '@ynput/ayon-react-components'
import { EditorTaskNode, TaskNodeMap } from '@shared/containers/ProjectTreeTable'
import { ProjectModelWithProducts, usePowerpack } from '@shared/context'
import { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import {
  queryFilterToClientFilter,
  clientFilterToQueryFilter,
} from '@shared/containers/ProjectTreeTable/utils'
import { useDateRangeFilter, CustomDateRangeDialog } from '@shared/components/SearchFilter'
import { detectRelativeDatePattern } from '@shared/components/SearchFilter/filterDates'
import { useSlicerContext } from '@shared/containers'
import { pastedListToSearch } from '@shared/util'
import { useProjectFoldersContext } from '@shared/context'

interface SearchFilterWrapperProps
  extends Omit<BuildFilterOptions, 'scope' | 'scopes' | 'data' | 'power'>,
    Omit<SearchFilterProps, 'options' | 'onFinish' | 'filters' | 'onChange'> {
  projectInfo?: ProjectModelWithProducts
  tasksMap?: TaskNodeMap
  keepAppliedOptionsVisible?: boolean
  scope?: BuildFilterOptions['scope']
  scopes?: ScopeWithFilterTypes[]
  queryFilters?: QueryFilter
  onChange?: (queryFilters: QueryFilter) => void
  // nested filter next to the search bar: shown when onAdvancedFilterChange is given
  advancedFilter?: QueryFilter
  // `filter`: the search bar's filter, saved together with it (filters moved into it)
  onAdvancedFilterChange?: (advancedFilter: QueryFilter | undefined, filter?: QueryFilter) => void
  advancedFilterExclude?: string[] // option ids the advanced filter can't use
  data: BuildFilterOptions['data']
}

const SearchFilterWrapper: FC<SearchFilterWrapperProps> = ({
  queryFilters,
  onChange,
  advancedFilter,
  onAdvancedFilterChange,
  advancedFilterExclude,
  data: customData,
  filterTypes,
  projectNames,
  disabledFilters,
  projectInfo,
  tasksMap,
  keepAppliedOptionsVisible = false,
  scope,
  scopes,
  config,
  pt,
  ...props
}) => {
  const { pinnedSlice, setPinnedSlice } = useSlicerContext()
  const { getFolderById } = useProjectFoldersContext()

  // create a flat list of all the assignees (string[]) on all tasks (duplicated)
  // this is used to rank what assignees are shown in the filter first
  const allAssignees: string[] = useMemo(
    () =>
      tasksMap
        ? Array.from(tasksMap.values()).flatMap((task: EditorTaskNode) => task.assignees)
        : [],
    [tasksMap],
  )

  // build the data for the suggested options
  const data: BuildFilterOptions['data'] = {
    assignees: allAssignees,
    tags: projectInfo?.tags?.map((t) => t.name) || [],
    productTypes: projectInfo?.productTypes,
    ...customData,
    // TODO: find a way of getting all attribute values when all tasks are not loaded
  }

  const { setPowerpackDialog, powerLicense } = usePowerpack()
  const handlePowerClick = () => {
    setPowerpackDialog('advancedFilters')
    return false
  }

  const { options, groupOptions } = useBuildFilterOptions({
    filterTypes,
    projectNames,
    scope,
    scopes,
    data,
    config: {
      enableRelativeValues: true,
      prefixes: { attributes: 'attrib.' },
      ...config,
    },
    power: powerLicense,
  })

  // Convert QueryFilter to Filter[] for internal use
  const filters = useMemo(() => {
    const filters = queryFilterToClientFilter(queryFilters, options)
    const pinned: Filter | null =
      pinnedSlice && Object.keys(pinnedSlice.rowSelection).length > 0
        ? {
            id: pinnedSlice.sliceType + '__pinned',
            label: pinnedSlice.sliceType,
            type: 'string',
            inverted: false,
            operator: 'OR',
            values: Object.keys(pinnedSlice.rowSelection)
              .filter((id) => pinnedSlice.rowSelection[id])
              .map((id) => {
                const folder = getFolderById(id)
                return { id, label: folder?.label || folder?.name || id }
              }),
          }
        : null
    const filtersWithPinnedSlice = pinned ? [pinned, ...filters] : filters

    return filtersWithPinnedSlice
  }, [queryFilters, options, pinnedSlice, getFolderById])

  // keeps track of the filters whilst adding/removing filters
  const [localFilters, setLocalFilters] = useState<Filter[]>(filters)

  const shownOptions = useMemo(
    () => disableFeaturedVersionExcludes(options, localFilters),
    [options, localFilters],
  )

  const searchFilterRef = useRef<SearchFilterRef>(null)

  // Custom date range
  const dateRange = useDateRangeFilter()

  // Active search-chip edit: set when user clicks a search chip to edit it.
  // The dropdown opens in edit mode; our Enter interceptor updates/removes the chip.
  const editingSearchChipRef = useRef<string | null>(null)

  // Mirror of localFilters for use inside async DOM event handlers (keydown on
  // the dropdown input) that need the latest filters without stale closures.
  const localFiltersRef = useRef<Filter[]>(localFilters)
  localFiltersRef.current = localFilters

  useEffect(() => {
    setLocalFilters(filters)
  }, [JSON.stringify(filters)]) // Update filters when filters change

  const handleFilterChange = (newFilters: Filter[]) =>
    dateRange.wrapFilterChange(newFilters, localFilters, (cleaned) =>
      validateFilters(cleaned, setLocalFilters),
    )

  const handleCustomRangeApply = () =>
    dateRange.handleCustomRangeApply(localFilters, options, handleFinish, searchFilterRef)

  const handleCustomRangeClose = () => dateRange.handleCustomRangeClose()

  const handleAppliedOptionClickCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!keepAppliedOptionsVisible) return

    const option = (event.target as HTMLElement).closest('li')
    if (!option || option.dataset.parent) return

    const activeFilter = localFilters.find((filter) => filter.id.split('__')[0] === option.id)
    if (!activeFilter) return

    event.preventDefault()
    event.stopPropagation()
    searchFilterRef.current?.openFilter(activeFilter.id)
  }

  const handleOpenCustomRangeForFilter = (filterId: string) =>
    dateRange.openCustomRangeForFilter(filterId, localFilters)

  const validateFilters = (filters: Filter[], callback: (filters: Filter[]) => void) => {
    let validFilters = [...filters]

    // Expand comma-separated custom values into individual values so pasted lists
    // from spreadsheets (newlines/tabs are normalised to commas on paste) become
    // multiple OR-ed conditions rather than a single LIKE on the joined string.
    validFilters = validFilters.map((f) => {
      if (!f.values?.length) return f
      const expanded = f.values.flatMap((v) => {
        const id = (v as any).id
        const isCustom = (v as any).isCustom === true
        if (!isCustom || typeof id !== 'string' || !id.includes(',')) return [v]
        return id
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((p) => ({ ...(v as any), id: p, label: p }))
      })
      const deduped = Array.from(new Map(expanded.map((v) => [String((v as any).id), v])).values())
      return { ...f, values: deduped }
    })

    validFilters = resolveEnumCustomValues(validFilters, options)
    validFilters = normalizeVersionNumbers(validFilters)
    validFilters = includePickedFeaturedVersions(validFilters, localFilters)

    // Merge multiple text search filters (SEARCH_FILTER_ID) into one filter
    const searchFilters = validFilters.filter((f) => f.id.startsWith(SEARCH_FILTER_ID))
    if (searchFilters.length > 1) {
      // Collect all values and dedupe by id
      const mergedValuesRaw = searchFilters.flatMap((f) => f.values || [])
      const mergedValues = Array.from(
        new Map(mergedValuesRaw.map((v) => [String((v as any).id), v])).values(),
      )

      // Create merged filter; set id to the canonical SEARCH_FILTER_ID so downstream logic treats it as the search filter
      const mergedFilter = { ...searchFilters[0], id: SEARCH_FILTER_ID, values: mergedValues }

      // keep all non-search filters (match any variant that startsWith SEARCH_FILTER_ID) and append the merged search filter
      const nonSearch = validFilters.filter((f) => !f.id.startsWith(SEARCH_FILTER_ID))
      validFilters = [...nonSearch, mergedFilter]
    }

    callback(validFilters)
  }

  const handleFinish = (filters: Filter[]) => {
    // Dropdown closed (or filters committed) — search-chip edit session ends
    editingSearchChipRef.current = null

    // The pinned slice is display-only and must never be sent as a query filter.
    const pinnedId = pinnedSlice ? pinnedSlice.sliceType + '__pinned' : null
    const filtersWithoutPinnedSlice = pinnedId ? filters.filter((f) => f.id !== pinnedId) : filters
    const hadPinnedFilter = !!pinnedId && localFilters.some((f) => f.id === pinnedId)
    const isPinnedRemoved = hadPinnedFilter && !filters.some((f) => f.id === pinnedId)

    if (isPinnedRemoved) {
      setPinnedSlice(null)

      // Check if it's the only change
      const originalOtherFilters = localFilters.filter((f) => f.id !== pinnedId)

      if (JSON.stringify(filtersWithoutPinnedSlice) === JSON.stringify(originalOtherFilters)) {
        return
      }
    }

    validateFilters(filters, (validFilters) => {
      // Convert Filter[] back to QueryFilter and call onChange
      const queryFilter = clientFilterToQueryFilter(validFilters.filter((f) => f.id !== pinnedId))
      onChange?.(queryFilter)
    })
  }

  const { dropdown, searchBar, ...ptRest } = pt || {}

  // Spreadsheet paste: replace newlines/tabs with commas so the list becomes
  // multiple OR-ed values (downstream split happens in validateFilters and the
  // auto-fill onClick path). The input is React-controlled, so we preventDefault
  // and inject via the native setter to trigger its onChange.
  const handleDropdownPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (!(target instanceof HTMLInputElement)) return
    const normalized = pastedListToSearch(e.clipboardData?.getData('text') ?? '')
    if (normalized === null) return
    e.preventDefault()
    e.stopPropagation()

    const input = target
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? input.value.length
    const newValue = input.value.slice(0, start) + normalized + input.value.slice(end)

    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (nativeSetter) {
      nativeSetter.call(input, newValue)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }

    const caret = start + normalized.length
    input.setSelectionRange(caret, caret)
  }

  // Set the dropdown search input value via native setter to trigger React's
  // controlled onChange inside SearchFilterDropdown
  const prefillDropdownSearch = (text: string) => {
    const container = searchFilterRef.current?.getContainerElement()
    const input = container?.querySelector('ul .search input') as HTMLInputElement | null
    if (!input) return
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (nativeSetter) {
      nativeSetter.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    input.focus()
    input.select()
  }

  // Commit the current dropdown input value to the chip being edited.
  // Empty input removes the chip; non-empty input replaces its single value.
  const commitSearchChipEdit = (chipId: string, input: HTMLInputElement) => {
    const text = input.value.trim()
    const currentFilters = localFiltersRef.current
    if (!text) {
      handleFinish(currentFilters.filter((f) => f.id !== chipId))
    } else {
      const updated = currentFilters.map((f) =>
        f.id === chipId ? { ...f, values: [{ id: text, label: text }] } : f,
      )
      handleFinish(updated)
    }
    editingSearchChipRef.current = null
    searchFilterRef.current?.close()
  }

  // Before the advanced filter opens: applies what Confirm would apply and closes the
  // dropdown. close() alone would drop the values picked so far.
  const applySearchBar = () => {
    const chipId = editingSearchChipRef.current
    const input = searchFilterRef.current
      ?.getContainerElement()
      ?.querySelector('ul .search input') as HTMLInputElement | null
    if (chipId && input) {
      // a search chip being edited: keep the typed text
      commitSearchChipEdit(chipId, input)
    } else {
      const applied = localFiltersRef.current.filter((f) => f.values?.length)
      setLocalFilters(applied)
      handleFinish(applied)
      searchFilterRef.current?.close()
    }
  }

  const pinnedFilterId = pinnedSlice ? pinnedSlice.sliceType + '__pinned' : null
  const advancedFilterBar = useAdvancedFilterInSearchBar({
    value: advancedFilter,
    onChange: onAdvancedFilterChange,
    options,
    scopes: scopes?.map(({ scope }) => scope),
    exclude: advancedFilterExclude,
    filters: localFilters.filter((f) => f.id !== pinnedFilterId),
    applySearchBar,
    removeFilters: (ids) => {
      const kept = localFilters.filter((f) => !ids.includes(f.id))
      setLocalFilters(kept)
      searchFilterRef.current?.close()
      // the pinned slice is display-only, as in handleFinish
      return clientFilterToQueryFilter(kept.filter((f) => f.id !== pinnedFilterId))
    },
  })

  // While editing a search chip, intercept Enter on the dropdown input AND clicks
  // on the dropdown's Confirm button so the chip's value gets updated (or removed
  // if cleared). Without these intercepts the default Confirm path passes the
  // chip's original values to onConfirmAndClose, discarding the typed edit.
  const attachSearchEditCommitHandlers = (chipId: string) => {
    const container = searchFilterRef.current?.getContainerElement()
    const input = container?.querySelector('ul .search input') as HTMLInputElement | null
    if (!container || !input) return

    // Confirm button: match the child <span icon="check"> and climb to <button>.
    // textContent equality fails because it concatenates the icon's "check" text.
    const confirmBtn = container
      .querySelector('.toolbar span[icon="check"]')
      ?.closest('button') as HTMLButtonElement | null

    const cleanup = () => {
      input.removeEventListener('keydown', onKeyDown, true)
      confirmBtn?.removeEventListener('click', onConfirmClick, true)
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Enter') return
      if (editingSearchChipRef.current !== chipId) return
      ev.preventDefault()
      ev.stopPropagation()
      cleanup()
      commitSearchChipEdit(chipId, input)
    }

    const onConfirmClick = (ev: MouseEvent) => {
      if (editingSearchChipRef.current !== chipId) return
      ev.preventDefault()
      ev.stopPropagation()
      cleanup()
      commitSearchChipEdit(chipId, input)
    }

    input.addEventListener('keydown', onKeyDown, true) // capture phase: run before React's bubble handler
    confirmBtn?.addEventListener('click', onConfirmClick, true)
  }

  // Intercept clicks on filter chips (search prefill + datetime edit dialog)
  const handleSearchBarClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement

    // Don't intercept clicks on the remove (X) button or include/exclude toggle
    if (target.closest('.remove') || target.closest('.button')) return

    const chipEl = target.closest('.search-filter-item')
    if (!chipEl) return

    // Edit a search chip: let the default edit-mode dropdown open, prefill its
    // input with the chip's current value, and mark this chip as being edited
    // so the input's Enter handler updates it instead of creating a new filter.
    const chipId = chipEl.id
    if (chipId === SEARCH_FILTER_ID || chipId.startsWith(SEARCH_FILTER_ID + '__')) {
      const filter = localFilters.find((f) => f.id === chipId)
      if (filter?.values?.length) {
        const text = (filter.values[0].label || String(filter.values[0].id)).replace(/%/g, '')
        editingSearchChipRef.current = chipId
        // Wait for the dropdown to render (after default click handlers fire)
        requestAnimationFrame(() => {
          prefillDropdownSearch(text)
          attachSearchEditCommitHandlers(chipId)
        })
      }
      return
    }

    const datetimeFilter = localFilters.find(
      (f) => f.id === chipId && f.type === 'datetime' && f.values && f.values.length > 0,
    )

    if (!datetimeFilter) return

    // Check if it's a relative date (Today, This week, etc.) — let dropdown open normally
    const rangeValue = datetimeFilter.values?.[0]
    // Nullness chips (No Value / Has Value) have no date range to edit
    if (rangeValue?.id === 'noValue' || rangeValue?.id === 'hasValue') return
    if (rangeValue?.id) {
      const customIdContent = (rangeValue.id as string).replace('custom-', '')
      const firstZIndex = customIdContent.indexOf('Z')
      if (firstZIndex > 0) {
        const startISO = customIdContent.substring(0, firstZIndex + 1)
        const endISO = customIdContent.substring(firstZIndex + 2)
        if (detectRelativeDatePattern(startISO, endISO)) {
          // Relative date — let SearchFilter handle it (open dropdown)
          return
        }
      }
    }

    // Custom date range — intercept and open the edit dialog
    e.stopPropagation()
    handleOpenCustomRangeForFilter(datetimeFilter.id)
  }

  return (
    <>
      <SearchFilter
        ref={searchFilterRef}
        options={
          advancedFilterBar.option ? [...shownOptions, advancedFilterBar.option] : shownOptions
        }
        groupOptions={groupOptions}
        filters={localFilters}
        onChange={handleFilterChange}
        onFinish={handleFinish} // when changes are applied
        enableMultipleSameFilters={keepAppliedOptionsVisible}
        enableGlobalSearch={true}
        disabledFilters={disabledFilters}
        onClickCapture={handleAppliedOptionClickCapture}
        onPasteCapture={handleDropdownPaste}
        enableAutosuggestion={false}
        pt={{
          searchBar: {
            onClickCapture: handleSearchBarClickCapture,
            ...searchBar,
          },
          dropdown: {
            operationsTemplate: onAdvancedFilterChange && (
              <AdvancedFilterDropdownButton
                editor={advancedFilterBar.editor}
                onSwitch={advancedFilterBar.switchFilter}
              />
            ),
            pt: {
              item: {
                onClick: (event) => {
                  const listItem = (event.target as HTMLLIElement).closest('li')
                  if (!listItem) return true

                  // the "Advanced filter" entry at the end of the field list
                  if (!advancedFilterBar.handleItemClick(event)) return false

                  // PowerPack gating
                  if (listItem.querySelector('span[icon="bolt"]')) {
                    return handlePowerClick()
                  }

                  // Custom range: intercept click and open date picker instead
                  if (!dateRange.handleDropdownItemClick(event, localFilters, options)) {
                    return false // prevent SearchFilter from selecting this value
                  }

                  // Auto-fill: if user typed text and then clicked a filter type,
                  // create the filter with that text as value and prevent normal flow
                  // (which would reopen the dropdown to the values panel)
                  const searchInput = listItem.parentElement?.querySelector(
                    '.search input',
                  ) as HTMLInputElement
                  const searchText = searchInput?.value?.trim() || ''

                  if (searchText) {
                    const optionId = listItem.id
                    // Only for top-level filter types (no data-parent = not a value item)
                    const parentAttr = listItem.getAttribute('data-parent')
                    if (!parentAttr) {
                      const matchingOption = options.find((o) => o.id === optionId)
                      if (matchingOption?.allowsCustomValues) {
                        const newId = buildFilterId(optionId)
                        const parts = searchText
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean)
                        const values =
                          parts.length > 1
                            ? parts.map((v) => ({ id: v, label: v, isCustom: true }))
                            : [{ id: searchText, label: searchText, isCustom: true }]
                        const newFilter: Filter = {
                          id: newId,
                          label: matchingOption.label,
                          type: matchingOption.type,
                          icon: matchingOption.icon,
                          values,
                        }

                        handleFinish([...localFilters, newFilter])
                        searchFilterRef.current?.close()
                        return false // prevent SearchFilter from reopening values panel
                      }
                    }
                  }

                  return true
                },
              },
              hasNoOption: {
                contentAfter: powerLicense ? undefined : <Icon icon="bolt" />,
              },
              hasSomeOption: {
                contentAfter: powerLicense ? undefined : <Icon icon="bolt" />,
              },
            },
            ...dropdown,
          },
          ...ptRest,
        }}
        {...props}
      />
      {onAdvancedFilterChange && (
        <>
          <AdvancedFilterSlot
            searchFilterRef={searchFilterRef}
            value={advancedFilter}
            onChange={onAdvancedFilterChange}
            editor={advancedFilterBar.editor}
            fields={advancedFilterBar.fields}
            openRequest={advancedFilterBar.openRequest}
            searchBarFilters={advancedFilterBar.searchBarFilters}
          />
          <AdvancedFilterBarButton
            searchFilterRef={searchFilterRef}
            value={advancedFilter}
            editor={advancedFilterBar.editor}
            movableCount={advancedFilterBar.movableCount}
            onMove={advancedFilterBar.moveToAdvancedFilter}
            onOpen={advancedFilterBar.open}
          />
        </>
      )}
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
        onApply={handleCustomRangeApply}
        onClose={handleCustomRangeClose}
      />
    </>
  )
}

export default SearchFilterWrapper
