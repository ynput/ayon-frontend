import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useViewsContext, useViewsState, useViewUpdateHelper } from '@shared/containers'
import type { RecordsTableState } from '@shared/containers'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import {
  convertColumnConfigToTanstackStates,
  convertTanstackStatesToColumnConfig,
  parseViewSorting,
  serializeViewSorting,
} from '@shared/util'
import { readLocalStorage } from '@shared/hooks/useLocalStorage'
import type { UsersViewSettings } from '../UsersSettings.types'
import { USER_COLUMN_IDS } from '../usersColumns'

const NO_FILTER: QueryFilter = { conditions: [] }

// where the browser kept the layout before the page had views
const LEGACY_TABLE_KEY = 'users-table'

const isKnown = ({ id }: { id: string }) => USER_COLUMN_IDS.includes(id)

const toViewColumns = ({ order = [], sizing = {}, visibility = {} }: RecordsTableState) =>
  convertTanstackStatesToColumnConfig(
    {
      columnOrder: order,
      columnSizing: sizing,
      // the table only lists the columns that differ from the default, which is visible
      columnVisibility: Object.fromEntries(
        USER_COLUMN_IDS.map((id) => [id, visibility[id] ?? true]),
      ),
      columnPinning: {},
    },
    USER_COLUMN_IDS,
  ).columns

/** The filter, sort and table layout of the users page, saved in the selected view */
export const useUsersViewState = () => {
  const { isLoadingViews, selectedView, isViewWorking } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const [filter = NO_FILTER, setFilter] = useViewsState<UsersViewSettings, 'filter'>('filter')
  const [columns, setColumns] = useViewsState<UsersViewSettings, 'columns'>('columns')
  const [sortBy, setSortBy] = useViewsState<UsersViewSettings, 'sortBy'>('sortBy')

  const tableState = useMemo((): RecordsTableState => {
    const { columnOrder, columnSizing, columnVisibility } = convertColumnConfigToTanstackStates({
      columns,
    })
    return {
      order: columnOrder,
      sizing: columnSizing,
      visibility: columnVisibility,
      // the server refuses a sort it doesn't know
      sorting: parseViewSorting(sortBy).filter(isKnown),
    }
  }, [columns, sortBy])

  // several changes can come before the next render
  const layoutRef = useRef(tableState)
  layoutRef.current = tableState

  const setTableState = useCallback(
    ({ sorting, ...layout }: RecordsTableState) => {
      if (sorting) setSortBy(serializeViewSorting(sorting))
      if (!Object.keys(layout).length) return
      layoutRef.current = { ...layoutRef.current, ...layout }
      setColumns(toViewColumns(layoutRef.current))
    },
    [setColumns, setSortBy],
  )

  // the layout this browser saved goes to the working view once, unless that has its own by now
  const hasLayout = !!columns?.length || !!sortBy?.length
  const isMigrating = useRef(false)
  useEffect(() => {
    if (isLoadingViews || (selectedView && !isViewWorking)) return
    const { order, sizing, sorting } = readLocalStorage<RecordsTableState>(LEGACY_TABLE_KEY, {})
    const hasColumns = !!order?.length || !!Object.keys(sizing ?? {}).length
    if (hasLayout || (!hasColumns && !sorting?.length))
      return localStorage.removeItem(LEGACY_TABLE_KEY)
    if (isMigrating.current) return
    isMigrating.current = true
    // in one update: without a view yet, each would create its own
    void updateViewSettings(
      {
        ...(hasColumns
          ? { columns: toViewColumns({ order: order?.filter((id) => isKnown({ id })), sizing }) }
          : {}),
        sortBy: serializeViewSorting(sorting?.filter(isKnown)),
      },
      () => {},
      null,
      {},
    )
  }, [isLoadingViews, selectedView, isViewWorking, hasLayout, updateViewSettings])

  return { filter, setFilter, tableState, setTableState, isLoadingViews }
}
