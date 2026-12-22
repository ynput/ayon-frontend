/**
 * Unified hook for managing all overview page view settings.
 *
 * The hook handles:
 * - Filter settings (QueryFilter format)
 * - Hierarchy visibility toggle
 * - Column configurations (ColumnsConfig format)
 *
 * Must be used within a ViewsProvider context.
 */

import type { OverviewSettings } from '@shared/api'
import type { ColumnsConfig } from '@shared/containers/ProjectTreeTable/context/column-settings'
import {
  convertColumnConfigToTanstackStates,
  convertTanstackStatesToColumnConfig,
} from '@shared/util'
import { UpdateViewSettingsFn } from '../../utils/viewUpdateHelper'
import { AdvancedFilterSetting, useAdvancedFilterSetting } from './useAdvancedFilterSetting'
import { useState, useEffect, useCallback, useMemo } from 'react'

// Import the internal QueryFilter type that the app uses
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'

type Return = AdvancedFilterSetting & {
  // Filter management
  filters: QueryFilter
  onUpdateFilters: (filters: QueryFilter) => void

  // Hierarchy management
  showHierarchy: boolean
  onUpdateHierarchy: (showHierarchy: boolean) => void

  // Column management
  columns: ColumnsConfig
  onUpdateColumns: (columns: ColumnsConfig, allColumnIds?: string[]) => void
  // Atomic groupBy + showHierarchy update (avoids 2-PATCH race)
  onUpdateGroupBy: (groupBy: string | undefined, showHierarchy: boolean, desc?: boolean) => void
  // Slicer type management
  sliceType: string | undefined
  onUpdateSliceType: (sliceType: string) => void
  // Tall rows for the task columns
  expandRows: boolean
  onUpdateExpandRows: (expandRows: boolean) => void
  // Task columns without tasks in scope left out
  dynamicTaskColumns: boolean
  onUpdateDynamicTaskColumns: (dynamicTaskColumns: boolean) => void
}

type Props = {
  viewSettings: OverviewSettings | undefined
  updateViewSettings: UpdateViewSettingsFn
}

export const useOverviewViewSettings = ({ viewSettings, updateViewSettings }: Props): Return => {
  // Local state for immediate updates
  const [localFilters, setLocalFilters] = useState<QueryFilter | null>(null)
  const [localHierarchy, setLocalHierarchy] = useState<boolean | null>(null)
  const [localColumns, setLocalColumns] = useState<ColumnsConfig | null>(null)
  const [localExpandRows, setLocalExpandRows] = useState<boolean | null>(null)
  const [localDynamicTaskColumns, setLocalDynamicTaskColumns] = useState<boolean | null>(null)

  // Get server settings
  const overviewSettings = viewSettings as OverviewSettings
  const serverFilters = (overviewSettings?.filter as any) ?? {}
  const serverHierarchy = overviewSettings?.showHierarchy ?? true
  const serverSliceType = overviewSettings?.sliceType

  const serverColumns = useMemo(
    () => convertColumnConfigToTanstackStates(overviewSettings),
    [JSON.stringify(viewSettings)],
  )

  // Sync local state with server when the relevant setting fields change.
  // Use per-field deps (not JSON.stringify(viewSettings)) so a change to one
  // field does not clear in-flight local state for unrelated fields, which
  // would cause a visible flicker during rapid sequential updates.
  useEffect(() => {
    setLocalFilters(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify((viewSettings as OverviewSettings)?.filter)])

  useEffect(() => {
    setLocalHierarchy(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    (viewSettings as OverviewSettings)?.showHierarchy,
    (viewSettings as OverviewSettings)?.groupBy,
  ])

  useEffect(() => {
    setLocalColumns(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify((viewSettings as OverviewSettings)?.columns)])

  useEffect(() => {
    setLocalExpandRows(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(viewSettings as OverviewSettings)?.expandRows])

  useEffect(() => {
    setLocalDynamicTaskColumns(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(viewSettings as OverviewSettings)?.dynamicTaskColumns])

  const advancedFilterSetting = useAdvancedFilterSetting(viewSettings, updateViewSettings)

  // Use local state if available, otherwise use server state
  const filters = localFilters !== null ? localFilters : serverFilters
  const showHierarchy = localHierarchy !== null ? localHierarchy : serverHierarchy
  const columns = localColumns || serverColumns
  const expandRows = localExpandRows ?? overviewSettings?.expandRows ?? false
  const dynamicTaskColumns =
    localDynamicTaskColumns ?? overviewSettings?.dynamicTaskColumns ?? false

  // Slice type update handler
  const noop = useCallback(() => {}, [])
  const onUpdateSliceType = useCallback(
    async (newSliceType: string) => {
      await updateViewSettings({ sliceType: newSliceType }, noop, newSliceType, {
        errorMessage: 'Failed to update slicer type',
      })
    },
    [updateViewSettings],
  )

  const onUpdateExpandRows = useCallback(
    async (newExpandRows: boolean) => {
      await updateViewSettings({ expandRows: newExpandRows }, setLocalExpandRows, newExpandRows, {
        errorMessage: 'Failed to update row expansion',
      })
    },
    [updateViewSettings],
  )

  const onUpdateDynamicTaskColumns = useCallback(
    async (newDynamicTaskColumns: boolean) => {
      await updateViewSettings(
        { dynamicTaskColumns: newDynamicTaskColumns },
        setLocalDynamicTaskColumns,
        newDynamicTaskColumns,
        { errorMessage: 'Failed to update task columns' },
      )
    },
    [updateViewSettings],
  )

  // Filter update handler
  const onUpdateFilters = useCallback(
    async (newFilters: QueryFilter) => {
      await updateViewSettings({ filter: newFilters as any }, setLocalFilters, newFilters, {
        errorMessage: 'Failed to update filter settings',
      })
    },
    [updateViewSettings],
  )

  // Hierarchy update handler
  const onUpdateHierarchy = useCallback(
    async (newShowHierarchy: boolean) => {
      // If turning hierarchy ON while grouped, clear groupBy in the same update
      if (newShowHierarchy && (columns as ColumnsConfig)?.groupBy) {
        const clearedColumns: ColumnsConfig = { ...columns, groupBy: undefined }
        // Optimistically update local columns to remove grouping
        setLocalColumns(clearedColumns)
        const settings = convertTanstackStatesToColumnConfig(clearedColumns)
        await updateViewSettings(
          { ...settings, showHierarchy: true },
          setLocalHierarchy,
          newShowHierarchy,
          { errorMessage: 'Failed to update hierarchy setting' },
        )
        return
      }

      await updateViewSettings(
        { showHierarchy: newShowHierarchy },
        setLocalHierarchy,
        newShowHierarchy,
        { errorMessage: 'Failed to update hierarchy setting' },
      )
    },
    [updateViewSettings, columns],
  )

  // Column update handler
  const onUpdateColumns = useCallback(
    async (tableSettings: ColumnsConfig, allColumnIds?: string[]) => {
      // Derive a stable allColumnIds if not provided to preserve order and grouping on server
      const derivedAll =
        allColumnIds ||
        [
          ...(tableSettings.columnOrder || []),
          ...Object.keys(tableSettings.columnVisibility || {}),
          ...((tableSettings.columnPinning?.left as string[]) || []),
          ...((tableSettings.columnPinning?.right as string[]) || []),
        ]
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i)

      const settings = convertTanstackStatesToColumnConfig(tableSettings, derivedAll)
      const hasGroupBy = !!tableSettings.groupBy

      // If grouping is being set, turn off hierarchy in the same update for consistency
      if (hasGroupBy) {
        // Optimistically reflect hierarchy off
        setLocalHierarchy(false)
      }

      await updateViewSettings(
        hasGroupBy ? { ...settings, showHierarchy: false } : settings,
        setLocalColumns,
        tableSettings,
        { errorMessage: 'Failed to update columns' },
      )
    },
    [updateViewSettings],
  )

  // Atomic groupBy + showHierarchy update.
  // Merges both fields into a single PATCH to avoid a race where two sequential
  // updateViewSettings calls both capture the same pre-update viewSettings snapshot
  // and the second overwrites the first.
  const onUpdateGroupBy = useCallback(
    async (groupBy: string | undefined, newShowHierarchy: boolean, desc?: boolean) => {
      const updates: Partial<OverviewSettings> = {
        showHierarchy: newShowHierarchy,
        groupBy: groupBy,
        groupSortByDesc: groupBy ? desc ?? false : undefined,
      }

      const baseColumns = columns as ColumnsConfig
      const newLocalColumns: ColumnsConfig = {
        ...baseColumns,
        groupBy: groupBy ? { id: groupBy, desc: desc ?? false } : undefined,
      }

      // Combined setter lets updateViewSettings manage optimism/reset for both
      // local states atomically (so error paths don't leave one stale).
      const combinedSetter = (value: { showHierarchy: boolean; columns: ColumnsConfig } | null) => {
        if (value === null) {
          setLocalHierarchy(null)
          setLocalColumns(null)
        } else {
          setLocalHierarchy(value.showHierarchy)
          setLocalColumns(value.columns)
        }
      }

      await updateViewSettings(
        updates,
        combinedSetter,
        { showHierarchy: newShowHierarchy, columns: newLocalColumns },
        { errorMessage: 'Failed to update grouping' },
      )
    },
    [updateViewSettings, columns],
  )

  return {
    filters,
    onUpdateFilters,
    ...advancedFilterSetting,
    showHierarchy,
    onUpdateHierarchy,
    columns,
    onUpdateColumns,
    onUpdateGroupBy,
    sliceType: serverSliceType,
    onUpdateSliceType,
    expandRows,
    onUpdateExpandRows,
    dynamicTaskColumns,
    onUpdateDynamicTaskColumns,
  }
}
