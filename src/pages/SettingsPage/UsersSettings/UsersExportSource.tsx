import { FC, useEffect, useLayoutEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { toast } from 'react-toastify'
import { skipToken } from '@reduxjs/toolkit/query'
import { dataImportApi, useGetUserNamesQuery, useGetUserPoolsQuery } from '@shared/api'
import type { AttributeModel, UserPoolModel, UsersPageArgs } from '@shared/api'
import { TABLE_EXPORT_SEARCH_PARAM, useTableExportContext } from '@shared/context'
import type { TableExportOptions, TableExportScope, TableExportSource } from '@shared/context'
import { isForImport, NOT_IMPORTABLE } from '@shared/containers/TableExport'
import type { RecordsTableState } from '@shared/containers'
import { getRequestErrorString } from '@shared/util'
import { getAttributeColumns, getUserColumnLabel, type UserColumnId } from './usersColumns'

// The export columns of the table's columns (by column id), in the table's default order.
// Projects access isn't a table column, it follows the default access.
const EXPORT_COLUMNS: { id: UserColumnId; key: string; label?: string }[] = [
  { id: 'name', key: 'name' },
  { id: 'fullName', key: 'attrib.fullName' },
  { id: 'email', key: 'attrib.email' },
  { id: 'userPool', key: 'user_pool' },
  { id: 'accessLevel', key: 'access_level' },
  { id: 'defaultAccessGroups', key: 'default_access_groups' },
  { id: 'defaultAccessGroups', key: 'access_groups', label: 'Projects access' },
  { id: 'hasPassword', key: 'has_password' },
  { id: 'active', key: 'active' },
  { id: 'invitation', key: 'invitation' },
]

// what Import CSV needs besides the name to restore the access level it can set
const IMPORT_COLUMNS = ['data.isAdmin', 'data.isDeveloper']

// a stable default while the pools load, so the source isn't rebuilt on every render
const NO_POOLS: UserPoolModel[] = []

// the Power Pack version with the users export
const POWERPACK_VERSION = '1.7.1'

type UsersExportSourceProps = {
  // the filter and sort of the table
  usersArgs: UsersPageArgs
  selectedUsers: string[]
  tableState: RecordsTableState
  // the attributes the table has columns for
  attributes: AttributeModel[]
}

// Registers the users table for the Power Pack export dialog
const UsersExportSource: FC<UsersExportSourceProps> = ({
  usersArgs,
  selectedUsers,
  tableState,
  attributes,
}) => {
  const tableExport = useTableExportContext()
  const registerSource = tableExport?.registerSource
  // Import CSV only imports users for admins
  const isAdmin = useSelector((state: any) => !!state.user.data.isAdmin)
  const { data: userPools = NO_POOLS } = useGetUserPoolsQuery()

  const [searchParams, setSearchParams] = useSearchParams()
  const isOpen = searchParams.has(TABLE_EXPORT_SEARCH_PARAM)
  // the columns Import CSV reads, only fetched while the dialog is open
  const { data: importFields } = dataImportApi.useExportFieldsQuery(
    { entityType: 'user' },
    { skip: !isAdmin || !isOpen },
  )

  // The dialog reads the rows at once, but the table has only loaded some of the users: the server
  // lists the names of all of them, and the dialog waits for that. The selection stays selected
  // while the filter hides it, so it is not filtered, only sorted.
  const { currentData: tableNames, error: tableError } = useGetUserNamesQuery(
    isOpen ? usersArgs : skipToken,
  )
  const { currentData: selectedNames, error: selectionError } = useGetUserNamesQuery(
    isOpen && selectedUsers.length ? { names: selectedUsers, sortBy: usersArgs.sortBy } : skipToken,
  )
  const isReady = !isOpen || (!!tableNames && (!selectedUsers.length || !!selectedNames))

  const error = tableError || selectionError
  useEffect(() => {
    if (!isOpen || !error) return
    toast.error(`Unable to export the users: ${getRequestErrorString(error)}`)
    setSearchParams((params) => {
      params.delete(TABLE_EXPORT_SEARCH_PARAM)
      return params
    })
  }, [isOpen, error, setSearchParams])

  const source = useMemo((): TableExportSource => {
    const importKeys = importFields && new Set(importFields.map((field) => field.key))
    const isImportable = (key: string, options: TableExportOptions) =>
      !isAdmin || !isForImport(options) || !importKeys || importKeys.has(key)

    // the table's visible columns in its order
    const { order = [], visibility = {} } = tableState
    const position = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length)
    const attributeColumns = getAttributeColumns(attributes).map(({ value, label }, index) => ({
      id: value,
      key: `attrib.${attributes[index].name}`,
      label,
    }))
    const exportColumns = [
      ...EXPORT_COLUMNS.map((column) => ({
        ...column,
        label: column.label ?? getUserColumnLabel(column.id),
      })),
      ...attributeColumns,
    ]
    const getColumns = (options: TableExportOptions) =>
      exportColumns
        .filter(
          ({ id, key }) =>
            (key !== 'user_pool' || userPools.length) &&
            // an import finds the users by name
            (visibility[id] !== false || (key === 'name' && isForImport(options))),
        )
        // sort is stable: columns the table doesn't list keep the default order
        .sort((a, b) => position(a.id) - position(b.id))

    const getNames = (scope: TableExportScope) =>
      (scope === 'selection' ? selectedNames : tableNames) ?? []

    return {
      projectName: '',
      canImport: isAdmin,
      importColumnsLabel: 'admin and developer',
      rowSelection: true,
      minPowerpackVersion: POWERPACK_VERSION,
      selectedRowsCount: selectedUsers.length,
      getSkippedColumns: (_scope, options) =>
        getColumns(options)
          .filter(({ key }) => !isImportable(key, options))
          .map(({ label }) => `${label} ${NOT_IMPORTABLE}`),
      getContent: (scope, options) => {
        const columns: string[] = []
        const columnLabels: Record<string, string> = {}
        for (const { key, label } of getColumns(options)) {
          if (!isImportable(key, options)) continue
          columns.push(key)
          columnLabels[key] = label
        }
        if (isAdmin && options.includeImportColumns) columns.push(...IMPORT_COLUMNS)
        return { users: { names: getNames(scope) }, columns, columnLabels }
      },
    }
  }, [
    tableNames,
    selectedNames,
    tableState,
    attributes,
    selectedUsers,
    userPools,
    importFields,
    isAdmin,
  ])

  // the dialog shows while there is a source; before the paint, so it doesn't flash before the names
  useLayoutEffect(
    () => (isReady ? registerSource?.(source) : undefined),
    [registerSource, source, isReady],
  )

  return null
}

export default UsersExportSource
