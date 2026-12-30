import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  generateWorkingView,
  useViewsContext,
  useViewsState,
  useViewUpdateHelper,
} from '@shared/containers'
import type { RecordsTableState } from '@shared/containers'
import type { SummaryCalc } from '@shared/containers/ProjectTreeTable/types/summaryTypes'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
import {
  convertColumnConfigToTanstackStates,
  convertTanstackStatesToColumnConfig,
  parseViewSorting,
  serializeViewSorting,
} from '@shared/util'
import { readLocalStorage } from '@shared/hooks/useLocalStorage'
import type { UsersViewSettings } from '../UsersSettings.types'
import { migrateUsersTableState, USERS_TABLE_STATE_KEY } from '../legacyTableState'
import { isAttributeColumn, USER_COLUMN_IDS, USERS_VIEW_TYPE } from '../usersColumns'

const NO_FILTER: QueryFilter = { conditions: [] }

// which summary each column shows, and the values its breakdown leaves out
export type ColumnSummaries = {
  calc: Record<string, SummaryCalc>
  hidden: Record<string, string[]>
}

const isLegacyColumn = ({ id }: { id: string }) => USER_COLUMN_IDS.includes(id)

const toViewColumns = (
  { order = [], sizing = {}, visibility = {} }: RecordsTableState,
  columnIds: string[],
  summaries?: ColumnSummaries,
) =>
  convertTanstackStatesToColumnConfig(
    {
      columnOrder: order,
      columnSizing: sizing,
      // the table only lists the columns that differ from the default
      columnVisibility: Object.fromEntries(
        columnIds.map((id) => [id, visibility[id] ?? !isAttributeColumn(id)]),
      ),
      columnPinning: {},
      columnSummaries: summaries?.calc,
      columnSummaryHidden: summaries?.hidden,
    },
    columnIds,
  ).columns

/**
 * The filter, sort and table layout of the users page, saved in the selected view.
 * `attributeColumnIds`: the columns the table has besides the fixed ones.
 */
export const useUsersViewState = (attributeColumnIds: string[]) => {
  const { isLoadingViews, workingView, workingSettings, setSelectedView } = useViewsContext()
  const { onCreateView } = useViewUpdateHelper()
  const [filter = NO_FILTER, setFilter] = useViewsState<UsersViewSettings, 'filter'>('filter')
  const [columns, setColumns] = useViewsState<UsersViewSettings, 'columns'>('columns')
  const [sortBy, setSortBy] = useViewsState<UsersViewSettings, 'sortBy'>('sortBy')

  const columnIds = useMemo(() => [...USER_COLUMN_IDS, ...attributeColumnIds], [attributeColumnIds])

  const { tableState, summaries } = useMemo(() => {
    const { columnOrder, columnSizing, columnVisibility, columnSummaries, columnSummaryHidden } =
      convertColumnConfigToTanstackStates({ columns })
    const summaries: ColumnSummaries = {
      calc: columnSummaries ?? {},
      hidden: columnSummaryHidden ?? {},
    }
    const tableState: RecordsTableState = {
      order: columnOrder,
      sizing: columnSizing,
      visibility: {
        ...Object.fromEntries(attributeColumnIds.map((id) => [id, false])),
        ...columnVisibility,
      },
      // the server refuses a sort it doesn't know
      sorting: parseViewSorting(sortBy).filter(({ id }) => columnIds.includes(id)),
    }
    return { tableState, summaries }
  }, [columns, sortBy, columnIds, attributeColumnIds])

  // several changes can come before the next render
  const layoutRef = useRef(tableState)
  layoutRef.current = tableState
  const summariesRef = useRef(summaries)
  summariesRef.current = summaries

  const setTableState = useCallback(
    ({ sorting, ...layout }: RecordsTableState) => {
      if (sorting) setSortBy(serializeViewSorting(sorting))
      if (!Object.keys(layout).length) return
      layoutRef.current = { ...layoutRef.current, ...layout }
      setColumns(toViewColumns(layoutRef.current, columnIds, summariesRef.current))
    },
    [setColumns, setSortBy, columnIds],
  )

  const setSummary = useCallback(
    <T extends keyof ColumnSummaries>(kind: T, id: string, value: ColumnSummaries[T][string]) => {
      const { current } = summariesRef
      summariesRef.current = { ...current, [kind]: { ...current[kind], [id]: value } }
      setColumns(toViewColumns(layoutRef.current, columnIds, summariesRef.current))
    },
    [setColumns, columnIds],
  )

  // the layout this browser saved goes to the working view once, except for what that already has
  const settings = workingSettings as UsersViewSettings | undefined
  const isMigrating = useRef(false)
  useEffect(() => {
    if (isLoadingViews || isMigrating.current) return
    isMigrating.current = true
    // from the table before that one
    migrateUsersTableState()
    const { order, sizing, sorting } = readLocalStorage<RecordsTableState>(
      USERS_TABLE_STATE_KEY,
      {},
    )
    const hasColumns = !!order?.length || !!Object.keys(sizing ?? {}).length
    const migrated: UsersViewSettings = {
      ...(hasColumns && !settings?.columns?.length
        ? {
            columns: toViewColumns(
              { order: order?.filter((id) => isLegacyColumn({ id })), sizing },
              USER_COLUMN_IDS,
            ),
          }
        : {}),
      ...(sorting?.length && !settings?.sortBy?.length
        ? { sortBy: serializeViewSorting(sorting.filter(isLegacyColumn)) }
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
      localStorage.removeItem(USERS_TABLE_STATE_KEY)
    }
    migrate().catch((error) => console.error('Unable to save the users table layout', error))
  }, [isLoadingViews, workingView, settings, onCreateView, setSelectedView])

  return {
    filter,
    setFilter,
    tableState,
    setTableState,
    summaries,
    setSummary,
    isLoadingViews,
  }
}
