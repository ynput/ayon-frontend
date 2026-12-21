import { ReactNode, useMemo } from 'react'
import { useGetTaskColumnStatsQuery, type FieldStats } from '@shared/api'
import { StatsOperation } from '@shared/api/generated'
import type { SummaryCalc } from '../types/summaryTypes'
import { useTaskColumnsContext } from './TaskColumnsContextInstance'
import { getTaskTypesFilter } from './taskColumnsHelpers'

// what the status column's summary is made of
const STATUS_TARGETS = [
  {
    field: 'status',
    aggregations: [StatsOperation.Distribution, StatsOperation.Filled, StatsOperation.NotFilled],
  },
]

/** a task column's summary until the user picks another: the bar of its tasks' statuses */
export const TASK_COLUMN_SUMMARY_CALC: SummaryCalc = 'values'

interface TaskColumnSummaryProps {
  taskType: string
  /** the column's summary is on: off, nothing is asked for */
  enabled: boolean
  children: (stats: FieldStats[] | undefined) => ReactNode
}

/**
 * A task column's footer: the statuses of its type's tasks in the page's scope (filter, search and
 * selection), counted by the server like the page's own task stats, not only the rows loaded. It
 * is mounted with the footer cell, so only the columns on screen ask.
 */
export const TaskColumnSummary = ({ taskType, enabled, children }: TaskColumnSummaryProps) => {
  const statsArgs = useTaskColumnsContext()?.statsArgs
  const args = useMemo(
    () =>
      statsArgs && {
        ...statsArgs,
        filter: getTaskTypesFilter([taskType], statsArgs.filter),
        targets: STATUS_TARGETS,
      },
    [statsArgs, taskType],
  )
  const { data } = useGetTaskColumnStatsQuery(args || { projectName: '' }, {
    skip: !enabled || !args,
  })

  return <>{children(data)}</>
}
