import { useEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import {
  Filter,
  getFilterFromId,
  Option,
  SearchFilter,
  SearchFilterRef,
} from '@ynput/ayon-react-components'
import { useGetStudioAccessGroupsQuery, useGetUserPoolsQuery } from '@shared/api'
import type { AttributeModel } from '@shared/api'
import {
  CustomDateRangeDialog,
  resolveEnumCustomValues,
  useBuildFilterOptions,
  useDateRangeFilter,
} from '@shared/components/SearchFilter'
import {
  clientFilterToQueryFilter,
  queryFilterToClientFilter,
} from '@shared/containers/ProjectTreeTable/utils'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import { usePowerpack } from '@shared/context'
import { getUserColumnLabel } from './usersColumns'

const Wrapper = styled.div`
  flex: 1;
  min-width: 200px;

  /* the filter bar spans the free toolbar width */
  & > div {
    width: 100%;
    max-width: unset;
  }
`

const text = (id: string, label: string, icon: string): Option => ({
  id,
  label,
  icon,
  type: 'string',
  values: [],
  allowsCustomValues: true,
  allowHasValue: true,
  allowNoValue: true,
})

const yesNo = (id: string, label: string, icon: string): Option => ({
  id,
  label,
  icon,
  type: 'boolean',
  singleSelect: true,
  values: [
    { id: 'true', label: 'Yes' },
    { id: 'false', label: 'No' },
  ],
})

const ACCESS_LEVELS = [
  { id: 'admin', label: 'Admin' },
  { id: 'manager', label: 'Manager' },
  { id: 'user', label: 'User' },
  { id: 'service', label: 'Service' },
]

const INVITATIONS = [
  { id: 'none', label: 'Not invited' },
  { id: 'pending', label: 'Pending' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'expired', label: 'Expired' },
]

// The ids are keys of the server's users filter
const useUserFilterOptions = (): Option[] => {
  const { powerLicense } = usePowerpack()
  const { data: userPools } = useGetUserPoolsQuery()
  const { data: accessGroups } = useGetStudioAccessGroupsQuery()

  return useMemo(() => {
    const groups = (accessGroups ?? []).map(({ name }) => ({ id: name, label: name }))
    const groupList = (id: string, label: string, icon: string): Option => ({
      id,
      label,
      icon,
      type: 'list_of_strings',
      operator: 'OR',
      values: groups,
      allowHasValue: true,
      allowNoValue: true,
      allowExcludes: powerLicense,
      operatorChangeable: powerLicense,
    })
    const oneOf = (id: string, label: string, icon: string, values: Option['values']): Option => ({
      id,
      label,
      icon,
      type: 'string',
      operator: 'OR',
      values,
      allowExcludes: powerLicense,
    })

    return [
      oneOf('accessLevel', getUserColumnLabel('accessLevel'), 'shield_person', ACCESS_LEVELS),
      ...(userPools?.length
        ? [
            {
              ...oneOf(
                'userPool',
                getUserColumnLabel('userPool'),
                'license',
                userPools.map(({ id, label }) => ({ id, label })),
              ),
              allowHasValue: true,
              allowNoValue: true,
            },
          ]
        : []),
      groupList('accessGroups', 'Projects access', 'key'),
      groupList('defaultAccessGroups', getUserColumnLabel('defaultAccessGroups'), 'key_vertical'),
      yesNo('active', getUserColumnLabel('active'), 'radio_button_checked'),
      yesNo('hasPassword', getUserColumnLabel('hasPassword'), 'password'),
      oneOf('invitation', getUserColumnLabel('invitation'), 'mail', INVITATIONS),
      text('attrib.fullName', getUserColumnLabel('fullName'), 'badge'),
      text('attrib.email', getUserColumnLabel('email'), 'alternate_email'),
    ]
  }, [userPools, accessGroups, powerLicense])
}

const NUMBER_TYPES = ['integer', 'float', 'list_of_integers']

const isValidNumber = (text: string, type?: string) =>
  text.trim() !== '' &&
  (type === 'float' ? Number.isFinite(Number(text)) : Number.isInteger(Number(text)))

// text typed into a filter by a number can't match anything, the server refuses it
const withoutInvalidNumbers = (filters: Filter[]) =>
  filters.map((filter) =>
    NUMBER_TYPES.includes(filter.type ?? '')
      ? {
          ...filter,
          values: filter.values?.filter(
            ({ id, isCustom }) => !isCustom || isValidNumber(id, filter.type),
          ),
        }
      : filter,
  )

interface UsersSearchFilterProps {
  filter: QueryFilter
  onChange: (filter: QueryFilter) => void
  attributes: AttributeModel[]
}

const UsersSearchFilter = ({ filter, onChange, attributes }: UsersSearchFilterProps) => {
  const { powerLicense, setPowerpackDialog } = usePowerpack()
  const userOptions = useUserFilterOptions()
  // their options are already loaded, the filter doesn't have to do it again
  const loadedAttributes = useMemo(
    () =>
      attributes.map((attribute) => ({
        ...attribute,
        data: { ...attribute.data, enumResolver: undefined },
      })),
    [attributes],
  )
  const { options: attributeOptions } = useBuildFilterOptions({
    scope: 'user',
    filterTypes: ['attributes'],
    projectNames: [],
    data: {},
    attributes: loadedAttributes,
    config: {
      enableExcludes: powerLicense,
      enableOperatorChange: powerLicense,
      enableRelativeValues: true,
      prefixes: { attributes: 'attrib.' },
    },
    power: powerLicense,
  })
  const options = [...userOptions, ...attributeOptions]
  const searchFilterRef = useRef<SearchFilterRef>(null)
  const dateRange = useDateRangeFilter()
  // the bar has no input any more once a range of dates closed it: a new one has
  const [barKey, setBarKey] = useState(0)
  const filters = queryFilterToClientFilter(filter, options)
  // the filters while they are being edited
  const [localFilters, setLocalFilters] = useState<Filter[]>(filters)
  useEffect(() => {
    setLocalFilters(filters)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)])

  const handleFinish = (next: Filter[]) => {
    // text typed into the filter by an attribute with options becomes the options it matches
    const valid = withoutInvalidNumbers(resolveEnumCustomValues(next, options)).filter(
      ({ values }) => !!values?.length,
    )
    // the saved filter may not change, then the bar would keep the removed text
    setLocalFilters(valid)
    // an empty filter, not nothing: that would leave the saved one
    onChange({ conditions: [], ...clientFilterToQueryFilter(valid) })
  }

  return (
    <Wrapper>
      <SearchFilter
        key={barKey}
        ref={searchFilterRef}
        options={options}
        filters={localFilters}
        onChange={(next) => dateRange.wrapFilterChange(next, localFilters, setLocalFilters)}
        onFinish={handleFinish}
        enableMultipleSameFilters={false}
        enableGlobalSearch
        pt={{
          searchBar: {
            onClickCapture: (event) => dateRange.handleSearchBarClickCapture(event, localFilters),
          },
          dropdown: {
            pt: {
              item: {
                onClick: (event) => {
                  const item = (event.target as HTMLElement).closest('li')
                  // the ready-made date ranges need Power Pack
                  if (item?.querySelector('span[icon="bolt"]')) {
                    setPowerpackDialog('advancedFilters')
                    return false
                  }
                  return dateRange.handleDropdownItemClick(event, localFilters, options)
                },
              },
            },
          },
        }}
      />
      <CustomDateRangeDialog
        isOpen={!!dateRange.customRangeFilterId}
        header={
          options.find(({ id }) => id === getFilterFromId(dateRange.customRangeFilterId ?? ''))
            ?.label ?? 'Custom range'
        }
        startDate={dateRange.customStartDate}
        endDate={dateRange.customEndDate}
        onStartDateChange={dateRange.setCustomStartDate}
        onEndDateChange={dateRange.setCustomEndDate}
        onApply={() =>
          dateRange.handleCustomRangeApply(
            localFilters,
            options,
            (next) => {
              handleFinish(next)
              setBarKey((key) => key + 1)
            },
            searchFilterRef,
          )
        }
        onClose={dateRange.handleCustomRangeClose}
      />
    </Wrapper>
  )
}

export default UsersSearchFilter
