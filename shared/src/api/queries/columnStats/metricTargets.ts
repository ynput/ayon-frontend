import type { VisibilityState } from '@tanstack/react-table'
import { StatsOperation } from '@shared/api/generated'
import { checkColumnVisibility } from '@shared/containers/ProjectTreeTable/utils/checkColumnVisibility'
import type { SummaryCalc, RowScope } from '@shared/containers/ProjectTreeTable/types/summaryTypes'
import { hasEnumOptions } from '@shared/util'

export type MetricTarget = {
  field: string // column or dot-path for JSONB, e.g. 'status' / 'attrib.fps'
  aggregations: StatsOperation[]
}

export type StatsEntity = 'folder' | 'task' | 'product' | 'version'

// matches both MetricTarget[] and the codegen'd single-or-array variables type
type TargetsArg = { targets?: { field: string }[] | { field: string } | null }
const targetFields = (arg?: TargetsArg): { field: string }[] => {
  const t = arg?.targets
  return Array.isArray(t) ? t : t ? [t] : []
}

export const isSummaryActive = (
  columnId: string,
  columnSummaries?: Record<string, SummaryCalc>,
  columnSummaryScopes?: Record<string, RowScope>,
): boolean => {
  const calc = columnSummaries?.[columnId]
  const scope = columnSummaryScopes?.[columnId]
  if (calc === 'none' || scope === 'none') return false
  return calc != null || scope != null
}

// True when at least one *visible* column has an active summary — lets callers
// skip the whole column-stats query when the user has every summary switched off.
// Visibility matters: a hidden column can still carry a stale summary value, but
// buildMetricTargets skips it, so it must not keep the query alive either.
export const anySummaryActive = (
  columnSummaries?: Record<string, SummaryCalc>,
  columnSummaryScopes?: Record<string, RowScope>,
  columnVisibility?: VisibilityState,
  defaultColumnVisibility?: VisibilityState,
): boolean => {
  const ids = new Set([
    ...Object.keys(columnSummaries ?? {}),
    ...Object.keys(columnSummaryScopes ?? {}),
  ])
  for (const id of ids) {
    if (columnVisibility && !checkColumnVisibility(columnVisibility, id, defaultColumnVisibility)) {
      continue
    }
    if (isSummaryActive(id, columnSummaries, columnSummaryScopes)) return true
  }
  return false
}

// The main count (name column) is on by default, so the footer always has at
// least that to show. Skip the stats fetch only when the user has explicitly
// turned the name count off too AND no other column has an active summary —
// otherwise the name cell has no data and can't be re-enabled.
export const shouldSkipColumnStats = (
  columnSummaries?: Record<string, SummaryCalc>,
  columnSummaryScopes?: Record<string, RowScope>,
  columnVisibility?: VisibilityState,
  defaultColumnVisibility?: VisibilityState,
): boolean =>
  columnSummaryScopes?.['name'] === 'none' &&
  !anySummaryActive(columnSummaries, columnSummaryScopes, columnVisibility, defaultColumnVisibility)

// refetch only when a target was added — hiding a column needs no query
export const hasNewTargetFields = (current?: TargetsArg, previous?: TargetsArg): boolean => {
  if (!current) return false
  if (!previous) return true
  const prevFields = new Set(targetFields(previous).map((t) => t.field))
  return targetFields(current).some((t) => !prevFields.has(t.field))
}

export const COUNTS: StatsOperation[] = [StatsOperation.Filled, StatsOperation.NotFilled]
// FILLED rides along so combined-scope averages can be weighted exactly
const NUMERIC: StatsOperation[] = [
  StatsOperation.Min,
  StatsOperation.Max,
  StatsOperation.Avg,
  StatsOperation.Sum,
  StatsOperation.Filled,
  StatsOperation.NotFilled,
]
// enum columns: counts power the fallback display, distribution the colored bar
export const ENUM: StatsOperation[] = [
  StatsOperation.Filled,
  StatsOperation.NotFilled,
  StatsOperation.Distribution,
]

export const CHECKS: StatsOperation[] = [StatsOperation.Checked, StatsOperation.NotChecked]

/** What to ask for an attribute; none for a type without a summary */
export const getAttributeAggregations = (
  data?: AttribFieldLike['data'],
): StatsOperation[] | undefined => {
  if (hasEnumOptions(data)) return ENUM
  switch (data?.type) {
    case 'integer':
    case 'float':
      return NUMERIC
    case 'string':
      return COUNTS
    case 'list_of_strings':
    case 'list_of_integers':
      // backend buckets the whole array as one serialized value; normalizeDistribution unnests it
      return ENUM
  }
}

// The table's unified subType column per entity (result columnName maps back
// to subType via COLUMN_ALIASES in columnStats).
const SUB_TYPE_FIELD: Record<StatsEntity, string> = {
  folder: 'folder_type',
  task: 'task_type',
  product: 'product_type',
  version: 'product_type',
}

// Structural subset of ProjectTableAttribute — two near-identical versions of
// that type exist (types/index vs hooks/useAttributesList, data.type optional
// in the latter); only these fields are needed here so accept both.
type AttribFieldLike = {
  name: string
  scope?: string[] | null
  data?: { type?: string; enum?: unknown[] }
}

type BuildMetricTargetsArgs = {
  entity: StatsEntity
  attribs: AttribFieldLike[]
  columnVisibility: VisibilityState
  // resolved the same way the table resolves it (opt-in): a column absent from
  // both maps is hidden, so it must NOT be aggregated
  defaultColumnVisibility?: VisibilityState
  columnSummaries?: Record<string, SummaryCalc>
  columnSummaryScopes?: Record<string, RowScope>
  extraFields?: string[] // visible, summary-active page columns, e.g. 'product_base_type'
}

// Targets for the footer over the columns the user can actually see.
// Skipped on purpose — the backend errors on these, and one bad target fails
// the whole query, killing every other column's stats too:
// datetime ("cannot cast type timestamp with time zone to numeric") and
// boolean attribs ("operator does not exist: text = boolean").
export const buildMetricTargets = ({
  entity,
  attribs,
  columnVisibility,
  defaultColumnVisibility,
  columnSummaries,
  columnSummaryScopes,
  extraFields = [],
}: BuildMetricTargetsArgs): MetricTarget[] => {
  const isVisible = (columnId: string) =>
    checkColumnVisibility(columnVisibility, columnId, defaultColumnVisibility)
  const isActive = (columnId: string) =>
    isVisible(columnId) && isSummaryActive(columnId, columnSummaries, columnSummaryScopes)

  const targets: MetricTarget[] = []
  if (entity === 'version') {
    // versions have no `name` column (display name derives from the version
    // number) — status is non-null and doubles as the row-count anchor, so it
    targets.push({ field: 'status', aggregations: isActive('status') ? ENUM : COUNTS })
  } else {
    // name counts always — they feed the main folders/tasks count cell
    targets.push({ field: 'name', aggregations: COUNTS })
    if (isActive('status')) targets.push({ field: 'status', aggregations: ENUM })
  }
  if (isActive('tags')) targets.push({ field: 'tags', aggregations: ENUM })
  if (entity === 'task' && isActive('assignees')) {
    targets.push({ field: 'assignees', aggregations: ENUM })
  }
  // version-only columns: sending them for other entities fails the whole stats query
  if (entity === 'version') {
    if (isActive('version')) targets.push({ field: 'version', aggregations: NUMERIC })
    if (isActive('author')) targets.push({ field: 'author', aggregations: ENUM })
  }

  // no visibility check: it's opt-in, and a name column missing from both maps would kill this
  const nameScope = columnSummaryScopes?.['name'] ?? 'all'
  // group entities sit on the primary scope, row entities on the secondary one
  const nameScopeCoversEntity = ['folder', 'product'].includes(entity)
    ? nameScope === 'all' || nameScope === 'primary'
    : nameScope === 'all' || nameScope === 'secondary'
  const nameBreakdown =
    columnSummaries?.['name'] === 'breakdown' &&
    isSummaryActive('name', columnSummaries, columnSummaryScopes) &&
    nameScopeCoversEntity
  const subTypeField = SUB_TYPE_FIELD[entity]
  if (isActive('subType') || nameBreakdown) {
    targets.push({ field: subTypeField, aggregations: ENUM })
  }

  for (const field of extraFields) {
    targets.push({ field, aggregations: ENUM })
  }

  for (const attrib of attribs) {
    if (attrib.scope && !attrib.scope.includes(entity)) continue
    if (!isActive(`attrib_${attrib.name}`)) continue

    let field = `attrib.${attrib.name}`
    if (['folder', 'task'].includes(entity)) {
      field = `inherited_attributes.${attrib.name}`
    }
    const aggregations = getAttributeAggregations(attrib.data)
    if (aggregations) targets.push({ field, aggregations })
  }

  return targets
}
