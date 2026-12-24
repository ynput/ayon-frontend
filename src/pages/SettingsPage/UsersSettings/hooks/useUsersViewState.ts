import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  generateWorkingView,
  useViewsContext,
  useViewsState,
  useViewUpdateHelper,
} from '@shared/containers'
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
import { USER_COLUMN_IDS, USERS_VIEW_TYPE } from '../usersColumns'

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
  const { isLoadingViews, workingView, workingSettings, setSelectedView } = useViewsContext()
  const { onCreateView } = useViewUpdateHelper()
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

  // the layout this browser saved goes to the working view once, except for what that already has
  const settings = workingSettings as UsersViewSettings | undefined
  const isMigrating = useRef(false)
  useEffect(() => {
    if (isLoadingViews || isMigrating.current) return
    isMigrating.current = true
    const { order, sizing, sorting } = readLocalStorage<RecordsTableState>(LEGACY_TABLE_KEY, {})
    const hasColumns = !!order?.length || !!Object.keys(sizing ?? {}).length
    const migrated: UsersViewSettings = {
      ...(hasColumns && !settings?.columns?.length
        ? { columns: toViewColumns({ order: order?.filter((id) => isKnown({ id })), sizing }) }
        : {}),
      ...(sorting?.length && !settings?.sortBy?.length
        ? { sortBy: serializeViewSorting(sorting.filter(isKnown)) }
        : {}),
    }
    const migrate = async () => {
      if (Object.keys(migrated).length) {
        const view = generateWorkingView({ ...settings, ...migrated })
        const payload = workingView ? { settings: view.settings } : view
        await onCreateView({ payload, viewType: USERS_VIEW_TYPE }, workingView?.id)
        if (!workingView) setSelectedView(view.id as string)
      }
      // only now: a failed save is tried again the next time
      localStorage.removeItem(LEGACY_TABLE_KEY)
    }
    migrate().catch((error) => console.error('Unable to save the users table layout', error))
  }, [isLoadingViews, workingView, settings, onCreateView, setSelectedView])

  return { filter, setFilter, tableState, setTableState, isLoadingViews }
}
