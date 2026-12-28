import { useMemo } from 'react'
import {
  transformAddonsTable,
  transformBundlesTable,
  transformVersionsTable,
  type AddonsVersionsBundles,
} from './helpers'

// Type definitions for the hook parameters and return values
interface TableDataItem {
  name?: string
  version?: string
  status: string[]
  tooltip?: string
  suffix?: string
}

interface UseGetTableDataReturn {
  addonsTableData: TableDataItem[]
  versionsTableData: TableDataItem[]
  bundlesTableData: TableDataItem[]
  filteredVersionsMap: ReturnType<typeof transformVersionsTable>[0]
  versionSort: (sortOrder: number) => (a: TableDataItem, b: TableDataItem) => number
}

const useGetTableData = (
  addonsVersionsBundles: AddonsVersionsBundles,
  selectedAddons: string[],
  selectedVersions: string[],
  deletedVersions: string[] = [],
): UseGetTableDataReturn => {
  const addonsTableData = useMemo(
    () => transformAddonsTable(addonsVersionsBundles),
    [addonsVersionsBundles],
  )

  const [filteredVersionsMap, versionsTableData, versionSort] = useMemo(
    () => transformVersionsTable(addonsVersionsBundles, selectedAddons, deletedVersions),
    [selectedAddons, addonsVersionsBundles, deletedVersions],
  )

  const bundlesTableData = useMemo(
    () => transformBundlesTable(addonsVersionsBundles, selectedAddons, selectedVersions),
    [addonsVersionsBundles, selectedAddons, selectedVersions],
  )

  return { addonsTableData, versionsTableData, bundlesTableData, filteredVersionsMap, versionSort }
}

export default useGetTableData

// Export the types for use in other files
export type { UseGetTableDataReturn, TableDataItem }
