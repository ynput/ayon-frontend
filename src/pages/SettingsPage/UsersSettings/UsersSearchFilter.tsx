import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Filter, Option, SearchFilter } from '@ynput/ayon-react-components'
import { useGetStudioAccessGroupsQuery, useGetUserPoolsQuery } from '@shared/api'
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

interface UsersSearchFilterProps {
  filter: QueryFilter
  onChange: (filter: QueryFilter) => void
}

const UsersSearchFilter = ({ filter, onChange }: UsersSearchFilterProps) => {
  const options = useUserFilterOptions()
  const filters = useMemo(() => queryFilterToClientFilter(filter, options), [filter, options])
  // the filters while they are being edited
  const [localFilters, setLocalFilters] = useState<Filter[]>(filters)
  useEffect(() => {
    setLocalFilters(filters)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)])

  return (
    <Wrapper>
      <SearchFilter
        options={options}
        filters={localFilters}
        onChange={setLocalFilters}
        // an empty filter, not nothing: that would leave the saved one
        onFinish={(next) => onChange({ conditions: [], ...clientFilterToQueryFilter(next) })}
        enableMultipleSameFilters={false}
        enableGlobalSearch
      />
    </Wrapper>
  )
}

export default UsersSearchFilter
