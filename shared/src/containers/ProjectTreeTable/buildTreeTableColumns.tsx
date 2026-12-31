import { ColumnDef, FilterFnOption, Row, SortingFn, sortingFns } from '@tanstack/react-table'
import {
  EntityData,
  EntityScope,
  EntityType,
  getScopedEntity,
  getScopedValue,
  isFieldSupported,
  ParentColumnDefinition,
  TableRow,
  VersionEntityData,
} from './types/table'
import { ProjectTableAttribute, BuiltInFieldOptions } from './types'
import {
  CellWidget,
  EntityWidget,
  MetaWidget,
  EntityNameWidget,
  GroupHeaderWidget,
  ThumbnailWidget,
} from './widgets'
import { getCellId, getScopedColumnId, parseScopedColumnId } from './utils/cellUtils'
import { isAttribPending } from './utils/attribNames'
import { LinkColumnHeader, TableCellContent } from './ProjectTreeTable.styled'
import clsx from 'clsx'
import { SelectionCell } from './components/SelectionCell'
import RowSelectionHeader from './components/RowSelectionHeader'
import { TableGroupBy, useCellEditing, useColumnSettingsContext } from './context'
import {
  LISTS_COLUMN_ID,
  REVIEW_SESSIONS_COLUMN_ID,
  ROW_SELECTION_COLUMN_ID,
  ROW_SELECTION_COLUMN_WIDTH,
} from './constants'
import { NEXT_PAGE_ID, parseGroupId } from './hooks/useBuildGroupByTableData'
import LoadMoreWidget from './widgets/LoadMoreWidget'
import type { AttributeData, LinkTypeModel } from '@shared/api'
import { LinkWidgetData } from './widgets/LinksWidget'
import { SubtasksWidgetData } from './widgets/SubtasksWidget'
import { ListsWidgetData } from './widgets/ListsWidget'
import { LIST_COLUMN_IDS, LIST_COLUMNS, isListColumnEntityType } from './utils/listColumns'
import { Icon } from '@ynput/ayon-react-components'
import {
  getAttributeIcon,
  getEntityTypeIcon,
  hasEnumOptions,
  toDropdownErrorText,
  userAvatarIcon,
} from '@shared/util'
import type { NameWidgetData } from '@shared/components/RenameForm/RenameForm'
import { isEntityRestricted, READ_ONLY } from './utils/restrictedEntity'
import { getColumnDisplayConfig } from './types/columnConfig'
import { ENTITY_COLUMN_IDS, normalizeColumnId } from './utils/columnIds'
import { getFolderColumnEntity, getFolderColumnValue } from './utils/folderColumn'
import { upperFirst } from 'lodash'

export const isEntityExpandable = (entityType: string) => ['folder', 'product'].includes(entityType)

export const COLUMN_MIN_SIZE = 50

// attributes whose edit is applied to every selected cell of the column
const MULTI_CELL_EDIT_TYPES: AttributeData['type'][] = [
  'string',
  'integer',
  'float',
  'boolean',
  'datetime',
]
const supportsMultiCellEdit = (data: AttributeData) =>
  hasEnumOptions(data) || MULTI_CELL_EDIT_TYPES.includes(data.type)

export const COLUMN_LABELS: Record<string, string> = {
  thumbnail: 'Thumbnail',
  status: 'Status',
  entityType: 'Entity type',
  subType: 'Type',
  productType: 'Product type',
  assignees: 'Assignees',
  folder_entity: 'Folder',
  task_entity: 'Task',
  author: 'Author',
  version: 'Version number',
  version_entity: 'Version',
  product: 'Product name',
  productBaseType: 'Base type',
  taskType: 'Task type',
  folderType: 'Folder type',
  tags: 'Tags',
  createdAt: 'Created at',
  createdBy: 'Created by',
  updatedAt: 'Updated at',
  updatedBy: 'Updated by',
  subtasks: 'Subtasks',
  comments: 'Latest comments',
  [LISTS_COLUMN_ID]: LIST_COLUMNS[LISTS_COLUMN_ID].label,
  [REVIEW_SESSIONS_COLUMN_ID]: LIST_COLUMNS[REVIEW_SESSIONS_COLUMN_ID].label,
}

export const getColumnLabel = (columnId: string, scopes: string[] = []) => {
  if (columnId === 'subType' && scopes.some((scope) => ['product', 'version'].includes(scope))) {
    return 'Product type'
  }
  const normalizedId = normalizeColumnId(columnId)
  // in a table of folders only (a folder list) the name column is already "Folder", and this
  // column shows each row's parent
  if (normalizedId === ENTITY_COLUMN_IDS.folder && scopes.length === 1 && scopes[0] === 'folder') {
    return 'Parent folder'
  }
  return COLUMN_LABELS[normalizedId] || columnId
}

// only ids getAttributeIcon can't resolve from the name alone
export const COLUMN_ICONS: Record<string, string> = {
  thumbnail: 'image',
  name: 'title',
  entityType: 'category',
  subType: 'category',
  productBaseType: 'category',
  productType: getEntityTypeIcon('product'),
  taskType: getEntityTypeIcon('task'),
  folderType: getEntityTypeIcon('folder'),
  folder_entity: getEntityTypeIcon('folder'),
  task_entity: getEntityTypeIcon('task'),
  version_entity: getEntityTypeIcon('version'),
  createdAt: getAttributeIcon('createdAt', 'datetime'),
  createdBy: 'person',
  updatedAt: getAttributeIcon('updatedAt', 'datetime'),
  updatedBy: 'person',
  subtasks: 'checklist',
  comments: getAttributeIcon('comment'),
  [LISTS_COLUMN_ID]: LIST_COLUMNS[LISTS_COLUMN_ID].icon,
  [REVIEW_SESSIONS_COLUMN_ID]: LIST_COLUMNS[REVIEW_SESSIONS_COLUMN_ID].icon,
}

export const getColumnIcon = (columnId: string) => {
  const id = normalizeColumnId(columnId)
  return COLUMN_ICONS[id] ?? getAttributeIcon(id)
}

type ColumnSortConfig = {
  sortKey?: string
  sortDescFirst?: boolean
  enabled: boolean
  label: string
  scopes?: string[]
}

// TanStack column IDs are also used by the UI state. Keep API sort keys here
// so a column can use a different identifier without leaking that detail into
// the table state.
export const COLUMN_SORT_CONFIG: Record<string, ColumnSortConfig> = {
  thumbnail: { enabled: false, label: COLUMN_LABELS.thumbnail },
  name: { sortKey: 'name', enabled: true, label: 'Name' },
  entityType: { enabled: false, label: COLUMN_LABELS.entityType },
  status: { sortKey: 'status', sortDescFirst: false, enabled: true, label: COLUMN_LABELS.status },
  assignees: {
    sortKey: 'assignees',
    enabled: true,
    label: COLUMN_LABELS.assignees,
    scopes: ['task'],
  },
  folder_entity: {
    sortKey: 'folderName',
    sortDescFirst: false,
    enabled: true,
    label: COLUMN_LABELS.folder_entity,
  },
  task_entity: {
    sortKey: 'taskName',
    enabled: false,
    label: COLUMN_LABELS.task_entity,
    scopes: ['version', 'product'],
  },
  author: {
    sortKey: 'author',
    enabled: true,
    label: COLUMN_LABELS.author,
    scopes: ['version', 'product'],
  },
  version: {
    sortKey: 'version',
    sortDescFirst: true,
    enabled: true,
    label: COLUMN_LABELS.version,
    scopes: ['version', 'product'],
  },
  version_entity: {
    sortKey: 'version',
    enabled: true,
    label: COLUMN_LABELS.version_entity,
    scopes: ['version', 'product'],
  },
  product: {
    sortKey: 'product',
    enabled: true,
    label: COLUMN_LABELS.product,
    scopes: ['version', 'product'],
  },
  productBaseType: {
    sortKey: 'productBaseType',
    enabled: true,
    label: COLUMN_LABELS.productBaseType,
    scopes: ['version', 'product'],
  },
  taskType: {
    sortKey: 'taskType',
    sortDescFirst: true,
    enabled: true,
    label: COLUMN_LABELS.taskType,
    scopes: ['version', 'product'],
  },
  folderType: {
    sortKey: 'folderType',
    enabled: true,
    label: COLUMN_LABELS.folderType,
    scopes: ['version', 'product'],
  },
  productType: {
    sortKey: 'productType',
    enabled: true,
    label: COLUMN_LABELS.productType,
    scopes: ['version', 'product'],
  },
  tags: { sortKey: 'tags', enabled: true, label: COLUMN_LABELS.tags },
  createdAt: { sortKey: 'createdAt', enabled: true, label: COLUMN_LABELS.createdAt },
  createdBy: { sortKey: 'createdBy', enabled: true, label: COLUMN_LABELS.createdBy },
  updatedAt: { sortKey: 'updatedAt', enabled: true, label: COLUMN_LABELS.updatedAt },
  updatedBy: { sortKey: 'updatedBy', enabled: true, label: COLUMN_LABELS.updatedBy },
  subtasks: { enabled: false, label: COLUMN_LABELS.subtasks },
  comments: { enabled: false, label: COLUMN_LABELS.comments },
  [LISTS_COLUMN_ID]: { enabled: false, label: COLUMN_LABELS[LISTS_COLUMN_ID] },
  [REVIEW_SESSIONS_COLUMN_ID]: { enabled: false, label: COLUMN_LABELS[REVIEW_SESSIONS_COLUMN_ID] },
}

type SortColumnLabel = { value: string; label: string }

export const getNameColumnLabel = (scopes: string[]) =>
  scopes.includes('version')
    ? 'Version / Product'
    : scopes.map((scope) => scope.charAt(0).toUpperCase() + scope.slice(1)).join(' / ')

export const getSortableColumnOptions = (scopes?: string[], columns: SortColumnLabel[] = []) =>
  Object.entries(COLUMN_SORT_CONFIG)
    .filter(
      ([, config]) =>
        config.enabled &&
        (!config.scopes || !scopes || config.scopes.some((scope) => scopes.includes(scope))),
    )
    .map(([id, config]) => ({
      id,
      label:
        columns.find((column) => normalizeColumnId(column.value) === id)?.label ||
        getColumnLabel(id, scopes),
    }))

export const isColumnSortable = (columnId: string) =>
  COLUMN_SORT_CONFIG[normalizeColumnId(columnId)]?.enabled ?? !columnId.startsWith('link_')

export const getColumnSortKey = (columnId?: string, showHierarchy = true, entityType?: string) => {
  if (!columnId) return undefined
  const normalizedColumnId = normalizeColumnId(columnId)
  if (parseScopedColumnId(normalizedColumnId).scope !== 'primary') return undefined
  if (normalizedColumnId === 'name' && !showHierarchy) return 'path'
  if (normalizedColumnId === 'subType') {
    if (entityType === 'folder') return 'folderType'
    if (entityType === 'product' || entityType === 'version') return 'productType'
    if (entityType === 'task') return 'taskType'
  }
  return COLUMN_SORT_CONFIG[normalizedColumnId]?.sortKey ?? normalizedColumnId
}

// a folder attribute column (folder_attrib_<name>) sorts by the attribute of the rows' folders
export const getFolderAttribSortKey = (columnId: string) => {
  const { scope, field, isAttrib } = parseScopedColumnId(columnId)
  return scope === 'folder' && isAttrib ? `folderAttrib.${field}` : undefined
}

// Wrapper function for sorting that pushes isLoading rows to the bottom
const withLoadingStateSort = (sortFn: SortingFn<any>): SortingFn<any> => {
  return (rowA, rowB, ...args) => {
    // If row loading states differ, prioritize non-loading rows
    if (rowA.original.isLoading !== rowB.original.isLoading) {
      return rowA.original.isLoading ? 1 : -1
    }
    // Otherwise, use the original sort function
    return sortFn(rowA, rowB, ...args)
  }
}

const naturalSortCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// With several sort keys a tie has to fall through to the next key, so only the
// last key breaks ties by name. A sorting function isn't given the table, it is
// reached through a cell and only when there is a tie.
const isLastSortKey = (row: Row<any>, columnId: string) => {
  const sorting = row.getAllCells()[0]?.getContext().table.getState().sorting
  return !sorting?.length || sorting[sorting.length - 1].id === columnId
}

const withNameTieBreaker = (sortFn: SortingFn<any>): SortingFn<any> => {
  return (rowA, rowB, ...args) => {
    const result = sortFn(rowA, rowB, ...args)
    if (result !== 0) return result
    if (!isLastSortKey(rowA, args[0])) return 0
    const labelA = rowA.original.primary.label || rowA.original.primary.name || ''
    const labelB = rowB.original.primary.label || rowB.original.primary.name || ''
    return naturalSortCollator.compare(labelA, labelB)
  }
}

const pathSort: SortingFn<any> = (rowA, rowB) => {
  const labelA =
    rowA.original.primary.label || rowA.original.primary.path || rowA.original.primary.name || ''
  const labelB =
    rowB.original.primary.label || rowB.original.primary.path || rowB.original.primary.name || ''
  return naturalSortCollator.compare(labelA, labelB)
}

const getVersionEntity = (row: TableRow): VersionEntityData | undefined => {
  const parent = row.parents?.version
  if (parent?.entityType === 'version') return parent
  return row.primary.entityType === 'version' ? row.primary : undefined
}

const getProductEntity = (row: TableRow): EntityData | undefined =>
  row.parents?.product || (row.primary.entityType === 'product' ? row.primary : undefined)

const getPrimarySubType = (row: TableRow) => {
  if (row.primary.entityType === 'version') {
    const product = getProductEntity(row)
    return product?.entityType === 'product' ? product.subType : undefined
  }
  return getScopedValue(row, 'primary', 'subType')
}

const getThumbnailEntity = (row: TableRow): EntityData | undefined =>
  row.primary.entityType === 'product' ? getVersionEntity(row) : row.primary

const getPrimaryAttributeEntity = (row: TableRow, attribute: ProjectTableAttribute): EntityData => {
  const isVersionOnly = attribute.scope?.length === 1 && attribute.scope[0] === 'version'
  return row.primary.entityType === 'product' && isVersionOnly
    ? getVersionEntity(row) || row.primary
    : row.primary
}

const getPrimaryAttributeValue = (row: TableRow, attribute: ProjectTableAttribute) => {
  const entity = getPrimaryAttributeEntity(row, attribute)
  return entity === row.primary
    ? getScopedValue(row, 'primary', attribute.name, true)
    : entity.attrib?.[attribute.name]
}

const valueLengthSort: SortingFn<any> = (rowA, rowB, columnId) => {
  const valueA = rowA.getValue(columnId)
  const valueB = rowB.getValue(columnId)
  const lengthA = Array.isArray(valueA) ? valueA.length : valueA ? String(valueA).length : 0
  const lengthB = Array.isArray(valueB) ? valueB.length : valueB ? String(valueB).length : 0
  return lengthA - lengthB
}

type AttribSortingFn = (rowA: any, rowB: any, columnId: string, attribute?: AttributeData) => number
// sort by the order of the enum options
const attribSort: AttribSortingFn = (rowA, rowB, columnId, attrib) => {
  const valueA = rowA.getValue(columnId)
  const valueB = rowB.getValue(columnId)
  // if attrib is defined and has enum options, use them
  if (attrib?.enum?.length) {
    const indexA = attrib.enum.findIndex((o) => o.value === valueA)
    const indexB = attrib.enum.findIndex((o) => o.value === valueB)
    return indexA - indexB
  } else if (attrib?.type === 'datetime') {
    return sortingFns.datetime(rowA, rowB, columnId)
  } else if (attrib?.type === 'boolean') {
    const boolA = valueA === true ? 1 : 0
    const boolB = valueB === true ? 1 : 0
    return boolA - boolB
  } else {
    return sortingFns.alphanumeric(rowA, rowB, columnId)
  }
}

export const isMultiSelectAttribute = (attribute: ProjectTableAttribute) =>
  attribute.data.type === 'list_of_strings'

export const getLinkLabel = (
  link: Pick<LinkTypeModel, 'linkType'>,
  direction: 'in' | 'out' | string,
) => `${link.linkType.charAt(0).toUpperCase() + link.linkType.slice(1)} (${direction})`

export const getLinkKey = (link: Pick<LinkTypeModel, 'name'>, direction: 'in' | 'out' | string) =>
  `${link.name.replaceAll('_', '').replaceAll('-', '').replaceAll('|', '_')}_${direction}`

// parent columns only show the side of the link their entity is on
export const getScopeLinkDirections = (
  link: Pick<LinkTypeModel, 'inputType' | 'outputType'>,
  scope: EntityScope,
): ('in' | 'out')[] =>
  scope === 'primary'
    ? ['in', 'out']
    : (['in', 'out'] as const).filter((direction) =>
        direction === 'out' ? link.inputType === scope : link.outputType === scope,
      )

export const getLinkColumnId = (
  link: Pick<LinkTypeModel, 'name'>,
  direction: 'in' | 'out' | string,
) => `link_${getLinkKey(link, direction)}`

export type DefaultColumns =
  | typeof ROW_SELECTION_COLUMN_ID
  | 'thumbnail'
  | 'name'
  | 'entityType'
  | typeof ENTITY_COLUMN_IDS.folder
  | 'status'
  | 'subType'
  | 'assignees'
  | 'tags'
  | 'createdAt'
  | 'createdBy'
  | 'updatedAt'
  | 'updatedBy'
  | 'comments'
  | typeof LISTS_COLUMN_ID
  | typeof REVIEW_SESSIONS_COLUMN_ID

export type TreeTableExtraColumn = {
  column: ColumnDef<TableRow>
  position?: number
  // id of the column this one is placed right after (also in a saved column order);
  // such a column is always shown and not saved in the column settings
  after?: string
}

export type BuildTreeTableColumnsProps = {
  scopes: string[]
  attribs: ProjectTableAttribute[]
  links: LinkTypeModel[]
  includeLinks?: boolean
  showHierarchy: boolean
  isFlatFolderView?: boolean
  options: BuiltInFieldOptions
  excluded?: (DefaultColumns | string)[]
  excludedSorting?: (DefaultColumns | string)[]
  groupBy?: TableGroupBy
  nameLabel?: string
  includeParents?: EntityType[]
  parentColumns?: ParentColumnDefinition[]
}

// the column header and its settings item both use this, so they always read the same
export const getScopedHeader = (scope: EntityScope, header: string) =>
  scope === 'primary' ? header : `${upperFirst(scope)} ${header}`

const createEntityColumn = (
  column: ColumnDef<TableRow>,
  field: string,
  scope: EntityScope,
): ColumnDef<TableRow> => {
  const id = getScopedColumnId(scope, field)
  const header =
    typeof column.header === 'string' ? getScopedHeader(scope, column.header) : column.header

  return {
    ...column,
    id,
    header,
    accessorFn: (row) => getScopedValue(row, scope, field),
    cell: (context) => {
      const entity = getScopedEntity(context.row.original, scope)
      if (!entity || context.row.original.group || context.row.original.metaType) return null
      if (!isFieldSupported(field, entity.entityType)) return <div className="readonly" />
      return typeof column.cell === 'function' ? column.cell(context) : column.cell
    },
  }
}

export const getParentColumnId = (definition: ParentColumnDefinition) =>
  definition.id || getScopedColumnId(definition.scope, definition.field)

// a parent column's cells are read-only (paste checks the same)
export const isParentColumnReadOnly = (definition: ParentColumnDefinition, readOnly?: string[]) =>
  definition.readOnly === true ||
  !!readOnly?.includes(getParentColumnId(definition)) ||
  (definition.readOnly !== false &&
    !!readOnly?.includes(definition.updateField || definition.field))

const createParentColumn = (definition: ParentColumnDefinition): ColumnDef<TableRow> => {
  const { scope, field } = definition
  const id = getParentColumnId(definition)
  const getEntity = (row: TableRow) => {
    if (row.group) return undefined
    return (
      getScopedEntity(row, scope) ||
      (definition.fallbackToPrimary && row.primary.entityType === scope ? row.primary : undefined)
    )
  }
  const getValue = (row: TableRow) => {
    const entity = getEntity(row)
    return entity
      ? getScopedValue(row, entity === row.primary ? 'primary' : scope, field)
      : undefined
  }

  return {
    id,
    header: definition.label,
    accessorFn: getValue,
    minSize: COLUMN_MIN_SIZE,
    enableSorting: false,
    enableResizing: true,
    enablePinning: true,
    enableHiding: true,
    sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.alphanumeric)),
    cell: ({ row, column, table }) => {
      const entity = getEntity(row.original)
      if (!entity || row.original.group || row.original.metaType) return null
      if (!isFieldSupported(field, entity.entityType)) return <div className="readonly" />

      const value = getValue(row.original)
      const meta = table.options.meta
      const updateField = definition.updateField || field
      const isReadOnly = isParentColumnReadOnly(definition, meta?.readOnly)

      return (
        <CellWidget
          rowId={row.id}
          className={clsx('parent-column', { loading: row.original.isLoading })}
          columnId={column.id}
          value={value}
          attributeData={{ type: definition.dataType || 'string' }}
          options={
            definition.optionKey
              ? meta?.options?.[definition.optionKey as keyof BuiltInFieldOptions]
              : undefined
          }
          isCollapsed={!!row.original.childOnlyMatch}
          isReadOnly={isReadOnly}
          onChange={(nextValue, _key, listChange) =>
            !isReadOnly &&
            meta?.updateEntities?.(
              {
                id: entity.id,
                rowId: row.id,
                type: entity.entityType,
                field: updateField,
                value: nextValue,
                entityData: entity,
              },
              // the selected cells of this column update their rows' parents
              { columnId: id, selection: meta?.selection, listChange },
            )
          }
        />
      )
    },
  }
}

const createParentAttributeColumn = (
  attribute: ProjectTableAttribute,
  scope: EntityType,
  enableSorting: boolean,
): ColumnDef<TableRow> => {
  const id = getScopedColumnId(scope, attribute.name, true)

  return {
    id,
    header: getScopedHeader(scope, attribute.data.title || attribute.name),
    accessorFn: (row) => getScopedValue(row, scope, attribute.name, true),
    minSize: COLUMN_MIN_SIZE,
    enableSorting,
    enableResizing: true,
    enablePinning: true,
    enableHiding: true,
    sortingFn: withLoadingStateSort(
      withNameTieBreaker((a, b, c) => attribSort(a, b, c, attribute.data)),
    ),
    cell: ({ row, column, table }) => {
      const entity = getScopedEntity(row.original, scope)
      if (!entity || row.original.group || row.original.metaType) return null

      const meta = table.options.meta
      const value = getScopedValue(row.original, scope, attribute.name, true)
      const isInherited = !entity.ownAttrib?.includes(attribute.name)
      const isReadOnly =
        attribute.readOnly ||
        meta?.readOnly?.includes(id) ||
        meta?.readOnly?.includes(`attrib_${attribute.name}`) ||
        meta?.readOnly?.includes('attrib') ||
        // all attributes of the scope (folder_attrib)
        meta?.readOnly?.includes(getScopedColumnId(scope, 'attrib'))

      return (
        <CellWidget
          rowId={row.id}
          className={clsx('attrib', {
            loading: row.original.isLoading || isAttribPending(entity, attribute.name),
          })}
          columnId={column.id}
          value={value}
          attributeData={{
            type: attribute.data.type || 'string',
            widget: attribute.data.widget,
          }}
          options={attribute.data.enum || []}
          isInherited={isInherited}
          isReadOnly={isReadOnly}
          onChange={(nextValue, _key, listChange) =>
            !isReadOnly &&
            meta?.updateEntities?.(
              {
                id: entity.id,
                rowId: row.id,
                type: entity.entityType,
                field: attribute.name,
                value: nextValue,
                entityData: entity,
                isAttrib: true,
              },
              // the selected cells of this column update their rows' parents
              {
                columnId: id,
                selection: supportsMultiCellEdit(attribute.data) ? meta?.selection : undefined,
                listChange,
              },
            )
          }
        />
      )
    },
  }
}

const createThumbnailColumn = (scope: EntityScope): ColumnDef<TableRow> => ({
  id: scope === 'primary' ? 'thumbnail' : getScopedColumnId(scope, 'thumbnail'),
  header: scope === 'primary' ? 'Thumbnail' : `${upperFirst(scope)} Thumbnail`,
  size: 63,
  minSize: 24,
  enableResizing: true,
  enableSorting: false,
  cell: ({ row, column, table }) => {
    if (row.original.group || row.original.metaType || row.original.isLoading) return null
    const meta = table.options.meta
    const entity =
      scope === 'primary' ? getThumbnailEntity(row.original) : getScopedEntity(row.original, scope)
    if (!meta || !entity) return null

    return (
      <ThumbnailWidget
        id={getCellId(row.id, column.id)}
        entityId={entity.id}
        entityType={entity.entityType}
        thumbnailHash={entity.thumbnailHash}
        icon={entity.icon || undefined}
        projectName={meta.projectName as string}
        className={clsx('thumbnail', { loading: row.original.isLoading })}
        isPlayable={entity.hasReviewables}
      />
    )
  },
})

const buildTreeTableColumns = ({
  scopes,
  attribs,
  links = [],
  includeLinks = true,
  showHierarchy,
  isFlatFolderView,
  options,
  excluded,
  excludedSorting,
  groupBy,
  nameLabel = 'Entity',
  includeParents = [],
  parentColumns: parentColumnDefinitions = [],
}: BuildTreeTableColumnsProps) => {
  const staticColumns: ColumnDef<TableRow>[] = []

  // Helper to check if a column should be included
  const isIncluded = (id: DefaultColumns | string) =>
    !excluded?.some((excludedId) => normalizeColumnId(excludedId) === normalizeColumnId(id))
  const canSort = (id: DefaultColumns | string) =>
    isColumnSortable(id) &&
    !excludedSorting?.some((excludedId) => normalizeColumnId(excludedId) === normalizeColumnId(id))

  // Conditionally add static columns
  if (isIncluded(ROW_SELECTION_COLUMN_ID)) {
    staticColumns.push({
      id: ROW_SELECTION_COLUMN_ID,
      enableResizing: false,
      enableSorting: false,
      enablePinning: false,
      enableHiding: false,

      header: () => <RowSelectionHeader />,
      cell: ({ row }) => {
        if (row.original.group || row.original.metaType) return null
        return <SelectionCell />
      },
      size: ROW_SELECTION_COLUMN_WIDTH,
      minSize: ROW_SELECTION_COLUMN_WIDTH,
      maxSize: ROW_SELECTION_COLUMN_WIDTH,
    })
  }

  if (isIncluded('thumbnail')) {
    staticColumns.push(createThumbnailColumn('primary'))
  }

  if (isIncluded('name')) {
    staticColumns.push({
      id: 'name',
      accessorFn: (row) => getScopedValue(row, 'primary', 'name'),
      header: nameLabel,
      // room for a short path next to the name ("…/010_0010", "renderMain - v004")
      size: 220,
      minSize: COLUMN_MIN_SIZE,
      sortingFn: withLoadingStateSort(pathSort),
      enableSorting: groupBy && groupBy.id !== 'folder' ? false : canSort('name'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: !(groupBy && groupBy.id !== 'folder'),
      cell: ({ row, column, table }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        const meta = table.options.meta
        const { isEditing } = useCellEditing()
        const { rowHeight = 40 } = useColumnSettingsContext()
        const cellId = getCellId(row.id, column.id)

        if (row.original.metaType) {
          return (
            <TableCellContent
              id={cellId}
              className={clsx('large', 'readonly', row.original.primary.entityType)}
              style={{
                paddingLeft: `calc(${row.depth * 1}rem + 8px)`,
                pointerEvents: 'none',
              }}
              tabIndex={0}
            >
              <MetaWidget
                metaType={row.original.metaType}
                label={row.original.primary.label || row.original.primary.name || ''}
              />
            </TableCellContent>
          )
        }

        if (row.original.id.endsWith(NEXT_PAGE_ID) && row.original.group) {
          return (
            <LoadMoreWidget
              id={row.original.group.value}
              onLoadMore={(id) => meta?.loadMoreRows?.(id)}
            />
          )
        }

        const isExpandable =
          row.getCanExpand() &&
          !!row.originalSubRows &&
          (isEntityExpandable(row.original.primary.entityType) || !!row.original.group)

        return (
          <TableCellContent
            id={cellId}
            className={clsx(
              'large',
              row.original.group ? 'group' : row.original.primary.entityType,
              {
                loading: row.original.isLoading,
                hierarchy: showHierarchy,
              },
            )}
            style={{
              paddingLeft: `calc(${row.depth * 1}rem + ${
                isExpandable || !row.getCanExpand() ? 0 : 32
              }px + 8px)`,
            }}
            tabIndex={0}
          >
            {row.original.group ? (
              <GroupHeaderWidget
                id={row.id}
                label={row.original.group.label}
                name={row.original.primary.name || ''}
                icon={row.original.group.icon}
                img={row.original.group.img}
                color={row.original.group.color}
                count={row.original.group.count}
                percentage={row.original.group.percentage}
                isExpanded={row.getIsExpanded()}
                isEmpty={row.original.group.count === 0}
                toggleExpanded={row.getToggleExpandedHandler()}
                pill={groupBy?.id === 'status' ? 'filled' : 'tinted'}
              />
            ) : (
              <EntityNameWidget
                id={row.id}
                entity={row.original.primary}
                path={!showHierarchy && !isFlatFolderView ? row.original.primary.path : undefined}
                isExpandable={isExpandable}
                isExpanded={row.getIsExpanded()}
                toggleExpandAll={() => meta?.toggleExpandAll?.([row.id])}
                toggleExpanded={row.getToggleExpandedHandler()}
                rowHeight={rowHeight}
                columnDisplayConfig={getColumnDisplayConfig(meta?.columnsConfig, 'name')}
              />
            )}
            {!row.original.group && isEditing(cellId) && (
              <CellWidget
                rowId={id}
                className={clsx('name', { loading: row.original.isLoading })}
                columnId={column.id}
                value={value}
                valueData={
                  {
                    name: row.original.primary.name,
                    label: row.original.primary.label,
                    meta,
                    entityRowId: id,
                    columnId: column.id,
                    hasVersions:
                      row.original.primary.entityType === 'folder' &&
                      !!row.original.primary.hasVersions,
                  } as NameWidgetData
                }
                entityType={type}
                attributeData={{ type: 'name' }}
                isCollapsed={!!row.original.childOnlyMatch}
                isReadOnly={meta?.readOnly?.includes(column.id)}
              />
            )}
          </TableCellContent>
        )
      },
    })
  }

  if (isIncluded('status')) {
    staticColumns.push({
      id: 'status',
      accessorFn: (row) => getScopedValue(row, 'primary', 'status'),
      // fits "Pending review" with its icon and chevron
      size: 190,
      minSize: COLUMN_MIN_SIZE,
      header: getColumnLabel('status'),
      sortingFn: withLoadingStateSort(
        withNameTieBreaker((a, b, c) =>
          attribSort(a, b, c, { enum: options.status, type: 'string' }),
        ),
      ),
      sortDescFirst: COLUMN_SORT_CONFIG.status.sortDescFirst,
      enableSorting: canSort('status'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      cell: ({ row, column, table }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        const meta = table.options.meta
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null

        return (
          <CellWidget
            rowId={id}
            className={clsx('status', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'string' }}
            options={meta?.options?.status.filter((s) => s.scope?.includes(type))}
            isCollapsed={!!row.original.childOnlyMatch}
            onChange={(value) =>
              meta?.updateEntities?.(
                { field: column.id, value, type, rowId: id },
                { selection: meta?.selection },
              )
            }
            isReadOnly={
              meta?.readOnly?.includes(column.id) ||
              isEntityRestricted(type) ||
              parseScopedColumnId(column.id).scope !== 'primary'
            }
            pt={{
              enum: {
                pt: {
                  template: {
                    pt: {
                      icon: {
                        style: {
                          fontVariationSettings: "'FILL' 1",
                        },
                      },
                    },
                  },
                },
              },
            }}
          />
        )
      },
    })
  }

  if (isIncluded('entityType')) {
    staticColumns.push({
      id: 'entityType',
      accessorFn: (row) => (row.group ? undefined : row.primary.entityType),
      header: getColumnLabel('entityType'),
      minSize: 20,
      enableSorting: false,
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.alphanumeric)),
      cell: ({ row, column, table }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        const cellId = getCellId(row.id, column.id)

        return (
          <TableCellContent
            id={cellId}
            className={clsx('entityType', READ_ONLY, type, { loading: row.original.isLoading })}
            tabIndex={0}
          >
            <Icon icon={getEntityTypeIcon(type)} /> {upperFirst(value)}
          </TableCellContent>
        )
      },
    })
  }

  if (isIncluded('subType')) {
    staticColumns.push({
      id: 'subType',
      accessorFn: getPrimarySubType,
      header: getColumnLabel('subType', scopes),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('subType'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortDescFirst: COLUMN_SORT_CONFIG.taskType.sortDescFirst,
      sortingFn: withLoadingStateSort(
        withNameTieBreaker((a, b, c) =>
          attribSort(a, b, c, {
            enum: [...options.folderType, ...options.taskType],
            type: 'string',
          }),
        ),
      ),
      cell: ({ row, column, table }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        const isProductType = type === 'product' || type === 'version'
        const fieldId =
          type === 'folder' ? 'folderType' : isProductType ? 'productType' : 'taskType'
        const meta = table.options.meta
        const folderHasVersions =
          type === 'folder' &&
          row.original.primary.entityType === 'folder' &&
          row.original.primary.hasVersions
        let options =
          type === 'folder'
            ? meta?.options?.folderType
            : type === 'task'
            ? meta?.options?.taskType
            : isProductType
            ? meta?.options?.productType
            : []
        // product types the anatomy does not define look like its default one, so that every
        // value in the column starts at the same place
        if (isProductType && value && !options?.some((option) => option.value === value)) {
          const { icon, color } = meta?.defaultProductType || {}
          options = [
            ...(options || []),
            { value, label: value, icon: icon || getEntityTypeIcon('product'), color },
          ]
        }
        return (
          <CellWidget
            rowId={id}
            className={clsx('subType', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'string' }}
            options={options}
            isCollapsed={!!row.original.childOnlyMatch}
            onChange={(value) =>
              meta?.updateEntities?.(
                { field: fieldId, value, type, rowId: row.id },
                { selection: meta?.selection },
              )
            }
            isReadOnly={
              isProductType ||
              meta?.readOnly?.includes(column.id) ||
              meta?.readOnly?.includes(fieldId) ||
              folderHasVersions ||
              parseScopedColumnId(column.id).scope !== 'primary'
            }
            tooltip={
              folderHasVersions
                ? 'Folder type cannot be edited when versions exist within the folder'
                : undefined
            }
            pt={{
              enum: {
                pt: {
                  template: {
                    iconOnlyColor: true,
                  },
                },
              },
            }}
          />
        )
      },
    })
  }

  if (isIncluded('assignees')) {
    staticColumns.push({
      id: 'assignees',
      accessorFn: (row) => getScopedValue(row, 'primary', 'assignees'),
      header: getColumnLabel('assignees'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('assignees'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(valueLengthSort)),
      cell: ({ row, column, table }) => {
        const meta = table.options.meta
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null

        if (type === 'folder')
          return (
            <CellWidget
              rowId={id}
              className={clsx('assignees', { loading: row.original.isLoading })}
              columnId={column.id}
              value=""
              isPlaceholder
            />
          )
        return (
          <CellWidget
            rowId={id}
            className={clsx('assignees', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'list_of_strings' }}
            options={meta?.options?.assignee}
            isCollapsed={!!row.original.childOnlyMatch}
            onChange={(value, _key, listChange) =>
              meta?.updateEntities?.(
                { field: column.id, value, type, rowId: row.id },
                { selection: meta?.selection, listChange },
              )
            }
            isReadOnly={
              meta?.readOnly?.includes(column.id) ||
              isEntityRestricted(type) ||
              parseScopedColumnId(column.id).scope !== 'primary'
            }
            pt={{
              enum: {
                multiSelectClose: value?.length === 0, // close the dropdown on first assignment
                search: true, // enable search at all times
                multipleOverride: false,
              },
            }}
          />
        )
      },
    })
  }

  if (isIncluded(ENTITY_COLUMN_IDS.folder)) {
    staticColumns.push({
      id: ENTITY_COLUMN_IDS.folder,
      accessorFn: (row) => getFolderColumnValue(row),
      header: getColumnLabel(ENTITY_COLUMN_IDS.folder, scopes),
      minSize: COLUMN_MIN_SIZE,
      sortDescFirst: COLUMN_SORT_CONFIG.folder_entity.sortDescFirst,
      sortingFn: withLoadingStateSort(pathSort),
      enableSorting: canSort(ENTITY_COLUMN_IDS.folder),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      cell: ({ row, column, table }) => {
        const folder = getFolderColumnEntity(row.original)
        if (!folder) return null

        return (
          <EntityWidget
            rowId={row.id}
            className="folder"
            columnId={column.id}
            value={folder.label || folder.name}
            entityId={folder.id}
            entityType="folder"
            subType={folder.entityType === 'folder' ? folder.subType : undefined}
            isLoading={row.original.isLoading}
          />
        )
      },
    })
  }

  // related task entity column for versions and products
  if (
    isIncluded(ENTITY_COLUMN_IDS.task) &&
    ['version', 'product'].some((s) => scopes.includes(s))
  ) {
    staticColumns.push({
      id: ENTITY_COLUMN_IDS.task,
      accessorFn: (row) => row.parents?.task?.label || row.parents?.task?.name,
      header: getColumnLabel(ENTITY_COLUMN_IDS.task),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort(ENTITY_COLUMN_IDS.task),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(pathSort),
      cell: ({ row, column }) => {
        const task = row.original.parents?.task
        if (!task || row.original.group || row.original.metaType) return null

        return (
          <EntityWidget
            rowId={row.id}
            className="task_entity"
            columnId={column.id}
            value={task.label || task.name}
            entityId={task.id}
            entityType="task"
            subType={task.entityType === 'task' ? task.subType : undefined}
            isLoading={row.original.isLoading}
          />
        )
      },
    })
  }

  // only show authors column for products
  if (isIncluded('author') && ['version', 'product'].some((s) => scopes.includes(s))) {
    staticColumns.push({
      id: 'author',
      accessorFn: (row) => getVersionEntity(row)?.author,
      header: getColumnLabel('author'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('author'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(pathSort),
      cell: ({ row, column, table }) => {
        if (row.original.group || row.original.metaType) return null
        const meta = table.options.meta
        const versionEntity = getVersionEntity(row.original)
        const value = versionEntity?.author || ''
        const type = versionEntity?.entityType || row.original.primary.entityType
        if (['group', NEXT_PAGE_ID].includes(type)) return null

        return (
          <CellWidget
            rowId={row.id}
            className={clsx('author', { loading: row.original.isLoading })}
            columnId={column.id}
            value={[value]}
            attributeData={{ type: 'list_of_strings' }}
            options={meta?.options?.assignee}
            isReadOnly={true}
            isInherited={type === 'product'} // products do not have authors, we just show the featured version's author
          />
        )
      },
    })
  }

  // version entity column for versions and products
  if (
    isIncluded(ENTITY_COLUMN_IDS.version) &&
    ['version', 'product'].some((s) => scopes.includes(s))
  ) {
    staticColumns.push({
      id: ENTITY_COLUMN_IDS.version,
      accessorFn: (row) => getVersionEntity(row)?.versionName || getVersionEntity(row)?.name,
      header: getColumnLabel(ENTITY_COLUMN_IDS.version),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort(ENTITY_COLUMN_IDS.version),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(pathSort),
      cell: ({ row, column }) => {
        if (row.original.group || row.original.metaType) return null
        const versionEntity = getVersionEntity(row.original)
        const value = versionEntity?.versionName || versionEntity?.name || ''
        const type = versionEntity?.entityType || row.original.primary.entityType
        if (['group', NEXT_PAGE_ID].includes(type)) return null
        let versionValue = value
        if (row.original.primary.entityType === 'product') {
          // show summary of versions for products
          versionValue = versionEntity
            ? `${versionEntity.versionName || versionEntity.name} (${
                row.original.primary.versionsCount || 0
              } versions)`
            : ''
        }

        return (
          <EntityWidget
            rowId={row.id}
            className="version-entity"
            columnId={column.id}
            value={versionValue}
            entityId={versionEntity?.id}
            entityType="version"
            isLoading={row.original.isLoading}
          />
        )
      },
    })
  }

  // version number column for versions and products
  if (isIncluded('version') && ['version', 'product'].some((s) => scopes.includes(s))) {
    staticColumns.push({
      id: 'version',
      accessorFn: (row) => getVersionEntity(row)?.version,
      header: getColumnLabel('version'),
      minSize: COLUMN_MIN_SIZE,
      sortDescFirst: COLUMN_SORT_CONFIG.version.sortDescFirst,
      enableSorting: canSort('version'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.basic)),
      cell: ({ row, column }) => {
        if (row.original.group || row.original.metaType) return null
        const versionEntity = getVersionEntity(row.original)
        const value = versionEntity?.version ?? 0
        const type = versionEntity?.entityType || row.original.primary.entityType
        if (['group', NEXT_PAGE_ID].includes(type)) return null

        return (
          <CellWidget
            rowId={row.id}
            className={clsx('version', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'integer' }}
            isReadOnly={true}
          />
        )
      },
    })
  }

  // product name column for versions and products
  if (isIncluded('product') && ['version', 'product'].some((s) => scopes.includes(s))) {
    staticColumns.push({
      id: 'product',
      accessorFn: (row) => getProductEntity(row)?.label || getProductEntity(row)?.name,
      header: getColumnLabel('product'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('product'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(pathSort),
      cell: ({ row, column }) => {
        if (row.original.group || row.original.metaType) return null
        const productEntity = getProductEntity(row.original)
        const value = productEntity?.label || productEntity?.name || ''
        const type = productEntity?.entityType || row.original.primary.entityType
        if (['group', NEXT_PAGE_ID].includes(type)) return null

        return (
          <CellWidget
            rowId={row.id}
            className={clsx('product', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'string' }}
            isReadOnly={true}
          />
        )
      },
    })
  }

  if (isIncluded('tags')) {
    staticColumns.push({
      id: 'tags',
      accessorFn: (row) => getScopedValue(row, 'primary', 'tags'),
      header: getColumnLabel('tags'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('tags'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(valueLengthSort)),
      cell: ({ row, column, table }) => {
        const meta = table.options.meta
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        return (
          <CellWidget
            rowId={id}
            className={clsx('tags', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'list_of_strings', widget: 'tags' }}
            options={meta?.options?.tag}
            isCollapsed={!!row.original.childOnlyMatch}
            onChange={(value, _key, listChange) =>
              meta?.updateEntities?.(
                { field: column.id, value, type, rowId: row.id },
                { selection: meta?.selection, listChange },
              )
            }
            isReadOnly={
              meta?.readOnly?.includes(column.id) ||
              isEntityRestricted(type) ||
              parseScopedColumnId(column.id).scope !== 'primary'
            }
            enableCustomValues
          />
        )
      },
    })
  }

  if (isIncluded('createdAt')) {
    staticColumns.push({
      id: 'createdAt',
      accessorFn: (row) => getScopedValue(row, 'primary', 'createdAt'),
      header: getColumnLabel('createdAt'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('createdAt'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.datetime)),
      cell: ({ row, column }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        return (
          <CellWidget
            rowId={id}
            className={clsx('createdAt', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'datetime' }}
            isCollapsed={!!row.original.childOnlyMatch}
            isReadOnly={true}
            pt={{ date: { showTime: true } }}
          />
        )
      },
    })
  }

  if (isIncluded('updatedAt')) {
    staticColumns.push({
      id: 'updatedAt',
      accessorFn: (row) => getScopedValue(row, 'primary', 'updatedAt'),
      header: getColumnLabel('updatedAt'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort('updatedAt'),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.datetime)),
      cell: ({ row, column }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        return (
          <CellWidget
            rowId={id}
            className={clsx('updatedAt', { loading: row.original.isLoading })}
            columnId={column.id}
            value={value}
            attributeData={{ type: 'datetime' }}
            isCollapsed={!!row.original.childOnlyMatch}
            isReadOnly={true}
            pt={{ date: { showTime: true } }}
          />
        )
      },
    })
  }

  for (const field of ['createdBy', 'updatedBy'] as const) {
    if (!isIncluded(field)) continue
    staticColumns.push({
      id: field,
      accessorFn: (row) => getScopedValue(row, 'primary', field),
      header: getColumnLabel(field),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: canSort(field),
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      sortingFn: withLoadingStateSort(withNameTieBreaker(sortingFns.alphanumeric)),
      cell: ({ row, column, table }) => {
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
        const assignees = table.options.meta?.options?.assignee || []
        const options =
          value && !assignees.some((option) => option.value === value)
            ? [
                ...assignees,
                {
                  value,
                  label: value,
                  icon: userAvatarIcon(value),
                },
              ]
            : assignees
        return (
          <CellWidget
            rowId={id}
            className={clsx(field, { loading: row.original.isLoading })}
            columnId={column.id}
            value={value ? [value] : []}
            attributeData={{ type: 'list_of_strings' }}
            options={options}
            isCollapsed={!!row.original.childOnlyMatch}
            isReadOnly
          />
        )
      },
    })
  }

  if (isIncluded('subtasks') && scopes.includes('task')) {
    staticColumns.push({
      id: 'subtasks',
      accessorFn: (row) => (row.primary.entityType === 'task' ? row.primary.subtasks : undefined),
      header: getColumnLabel('subtasks'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: false,
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      cell: ({ row, column, table }) => {
        const meta = table.options.meta
        const { value, id, type } = getValueIdType(row, column.id)
        if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null

        // only show for tasks
        if (type !== 'task') return <div className="readonly"></div>

        const subtasksData: SubtasksWidgetData = {
          taskId: parseGroupId(row.id) || row.original.primary.id,
          taskName: row.original.primary.name,
          folderId: row.original.parents?.folder?.id ?? undefined,
          subtasks: value || [],
        }

        return (
          <CellWidget
            rowId={id}
            className={clsx('subtasks', { loading: row.original.isLoading })}
            columnId={column.id}
            value={subtasksData.subtasks?.map((s: any) => s.label || s.name) || []}
            valueData={subtasksData}
            attributeData={{ type: 'subtasks' }}
            isReadOnly={meta?.readOnly?.includes(column.id)}
          />
        )
      },
    })
  }

  if (
    isIncluded('comments') &&
    scopes.some((s) => ['task', 'version', 'product', 'folder'].includes(s))
  ) {
    staticColumns.push({
      id: 'comments',
      accessorFn: (row) =>
        row.group
          ? undefined
          : row.primary.entityType === 'product'
          ? row.parents?.version?.latestComments || []
          : row.primary.latestComments || [],
      header: getColumnLabel('comments'),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: false,
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      cell: ({ row, column }) => {
        if (row.original.group || row.original.metaType) return null
        const isProductRow = row.original.primary.entityType === 'product'
        const entity = isProductRow
          ? row.original.parents?.version || row.original.primary
          : row.original.primary
        const value = isProductRow
          ? row.original.parents?.version?.latestComments || []
          : row.original.primary.latestComments || []
        const type = entity.entityType
        if (['group', NEXT_PAGE_ID].includes(type)) return null

        // loading placeholder rows have no entityType yet — let them through so the skeleton shows
        // products borrow their featured version's comments; folders only have data on GQL-fed pages (Lists)
        if (!row.original.isLoading && !['task', 'version', 'product', 'folder'].includes(type))
          return <div className="readonly"></div>

        return (
          <CellWidget
            rowId={row.id}
            className={clsx('comments', { loading: row.original.isLoading })}
            columnId={column.id}
            value={''}
            valueData={value || []}
            attributeData={{ type: 'comments' }}
            isCollapsed={!!row.original.childOnlyMatch}
            isReadOnly
          />
        )
      },
    })
  }

  for (const listColumnId of LIST_COLUMN_IDS) {
    if (
      !isIncluded(listColumnId) ||
      !scopes.some((scope) => isListColumnEntityType(listColumnId, scope))
    )
      continue

    staticColumns.push({
      id: listColumnId,
      header: getColumnLabel(listColumnId),
      minSize: COLUMN_MIN_SIZE,
      enableSorting: false,
      enableResizing: true,
      enablePinning: true,
      enableHiding: true,
      cell: ({ row, column }) => {
        const { group, metaType, isLoading, primary } = row.original
        if (group || metaType) return null
        if (!isLoading && !isListColumnEntityType(column.id, primary.entityType))
          return <div className="readonly"></div>

        const listsData: ListsWidgetData | undefined =
          !isLoading && isListColumnEntityType(column.id, primary.entityType)
            ? { entityId: primary.id, entityType: primary.entityType, columnId: column.id }
            : undefined

        return (
          <CellWidget
            rowId={row.id}
            className={clsx('lists', { loading: isLoading })}
            columnId={column.id}
            value={''}
            valueData={listsData}
            attributeData={{ type: 'lists' }}
            isReadOnly
          />
        )
      },
    })
  }

  const attributeColumns: ColumnDef<TableRow>[] = attribs
    .filter((attrib) => {
      // filter out attributes that are out of scope
      if (attrib.scope && !attrib.scope.some((s) => scopes.includes(s))) return false

      const columnId = 'attrib_' + attrib.name
      // Check if the specific attribute column is excluded
      // or if all built-in attributes are excluded and this is a built-in attribute
      if (!isIncluded(columnId)) return false
      if (attrib.builtin && !isIncluded('attrib')) return false
      return true
    })
    .map((attrib) => {
      const attribColumn: ColumnDef<TableRow> = {
        id: 'attrib_' + attrib.name,
        accessorFn: (row) => getPrimaryAttributeValue(row, attrib),
        header: attrib.data.title || attrib.name,
        minSize: COLUMN_MIN_SIZE,
        filterFn: 'fuzzy' as FilterFnOption<TableRow>,
        sortingFn: withLoadingStateSort(
          withNameTieBreaker((a, b, c) => attribSort(a, b, c, attrib.data)),
        ),
        enableSorting: !isMultiSelectAttribute(attrib) && canSort(attrib.name) && canSort('attrib'),
        enableResizing: true,
        enablePinning: true,
        enableHiding: true,
        cell: ({ row, column, table }) => {
          if (row.original.group || row.original.metaType) return null
          const meta = table.options.meta
          const columnIdParsed = column.id.replace('attrib_', '')
          const { type: rowType } = getValueIdType(row, columnIdParsed, 'attrib')
          const entity = getPrimaryAttributeEntity(row.original, attrib)
          const value = getPrimaryAttributeValue(row.original, attrib)
          const id = entity.id
          const type = entity.entityType
          const isInherited = !entity.ownAttrib?.includes(columnIdParsed)
          if (['group', NEXT_PAGE_ID].includes(type) || row.original.metaType) return null
          const outOfScopeAndNoValue =
            !attrib.scope?.includes(rowType as (typeof attrib.scope)[number]) &&
            (value === null || value === undefined)

          // if the attribute is not in scope, we should nothing
          if (outOfScopeAndNoValue) return null

          return (
            <CellWidget
              rowId={row.id}
              className={clsx('attrib', {
                // also while a column shown after the row was loaded is filled in
                loading: row.original.isLoading || isAttribPending(entity, attrib.name),
              })}
              columnId={column.id}
              value={value}
              attributeData={{
                type: attrib.data.type || 'string',
                widget: attrib.data.widget,
                enumResolver: attrib.data.enumResolver,
              }}
              options={attrib.data.enum || []}
              isLoadingOptions={!!attrib.enumIsLoading}
              tooltip={attrib.enumError}
              pt={{
                enum: { error: toDropdownErrorText(attrib.enumError) },
                // markdown attributes can mention the users, tasks and versions of the entity
                text: { mentionEntity: { entityId: id, entityType: type } },
              }}
              midnightExclusiveFields={row.original.midnightExclusiveFields}
              isCollapsed={!!row.original.childOnlyMatch}
              isInherited={isInherited}
              isReadOnly={
                // check attrib is not read only
                attrib.readOnly ||
                // or locked on this entity (a version's built-in attributes)
                !!meta?.isAttribLocked?.(type, attrib.name) ||
                // check if there is any other reason the cell should be read only
                meta?.readOnly?.some(
                  (id) => id === columnIdParsed || (id === 'attrib' && attrib.builtin),
                ) ||
                parseScopedColumnId(column.id).scope !== 'primary'
              }
              onChange={(value, _key, listChange) =>
                meta?.updateEntities?.(
                  {
                    field: columnIdParsed,
                    value,
                    type,
                    id,
                    isAttrib: true,
                    rowId: row.id,
                    entityData: entity,
                  },
                  {
                    selection:
                      entity === row.original.primary && supportsMultiCellEdit(attrib.data)
                        ? meta?.selection
                        : undefined,
                    listChange,
                  },
                )
              }
            />
          )
        },
      }
      return attribColumn
    })

  const createLinkColumns = (scope: EntityScope): ColumnDef<TableRow>[] => {
    const linkScopes: string[] = scope === 'primary' ? scopes : [scope]
    // a parent column on a row of that type (product links on a product row) is the row itself
    const isOwnEntity = (row: TableRow) => scope !== 'primary' && row.primary.entityType === scope
    const getLinkEntity = (row: TableRow) =>
      isOwnEntity(row) ? row.primary : getScopedEntity(row, scope)
    return links
      .filter((link) => {
        // Check if the link type is excluded
        if (!isIncluded(link.linkType) || !isIncluded('link')) return false
        // Check if inputType and outputType are in scopes
        if (!linkScopes.includes(link.inputType) && !linkScopes.includes(link.outputType))
          return false
        return true
      })
      .flatMap((link) =>
        getScopeLinkDirections(link, scope).map((direction) => {
          const linkColumnId = getLinkColumnId(link, direction)
          const columnId =
            scope === 'primary' ? linkColumnId : getScopedColumnId(scope, linkColumnId)
          return {
            id: columnId,
            accessorFn: (row) =>
              row.group ? undefined : getLinkEntity(row)?.links?.[getLinkKey(link, direction)],
            header: () => (
              <LinkColumnHeader>
                <span className="label">
                  {scope === 'primary' ? '' : `${upperFirst(scope)} `}
                  {getLinkLabel(link, direction)}
                </span>
                <Icon
                  icon={getEntityTypeIcon(direction === 'in' ? link.inputType : link.outputType)}
                />
              </LinkColumnHeader>
            ),
            minSize: COLUMN_MIN_SIZE,
            enableSorting: false,
            enableResizing: true,
            enablePinning: true,
            enableHiding: true,
            cell: ({ row, column, table }) => {
              if (row.original.group || row.original.metaType) return null
              const { id, value } = getValueIdType(row, column.id, 'links')
              const cellValue = value?.map((v: any) => v.label)
              const entity = getLinkEntity(row.original)
              if (!entity) return null
              const isLinksLoading = !!table.options.meta?.loadingLinksEntityIds?.has(entity.id)
              const valueData: LinkWidgetData = {
                links: value,
                direction,
                entityId: entity.id,
                entityType: entity.entityType,
                link: {
                  label: link.linkType,
                  linkType: link.name,
                  targetEntityType: direction === 'in' ? link.inputType : link.outputType,
                },
              }

              return (
                <CellWidget
                  rowId={id}
                  className={clsx('links', { loading: row.original.isLoading })}
                  columnId={column.id}
                  value={cellValue}
                  valueData={valueData}
                  folderId={row.original.parents?.folder?.id}
                  attributeData={{ type: 'links' }}
                  isLinksLoading={isLinksLoading}
                  isReadOnly={scope !== 'primary' && !isOwnEntity(row.original)}
                />
              )
            },
          }
        }),
      )
  }

  const linkColumns: ColumnDef<TableRow>[] = includeLinks ? createLinkColumns('primary') : []
  const parentColumnFields = new Set([
    'status',
    'assignees',
    'author',
    'version',
    'tags',
    'createdAt',
    'createdBy',
    'updatedAt',
    'updatedBy',
  ])
  const configuredParentFields = new Set(
    parentColumnDefinitions.map((definition) => `${definition.scope}:${definition.field}`),
  )
  const genericParentColumns = includeParents.flatMap((scope) =>
    staticColumns
      .filter(
        (column) =>
          parentColumnFields.has(column.id as string) &&
          !configuredParentFields.has(`${scope}:${column.id as string}`),
      )
      .map((column) => createEntityColumn(column, column.id as string, scope)),
  )
  const configuredParentColumns = parentColumnDefinitions
    .filter((definition) => includeParents.includes(definition.scope))
    .map(createParentColumn)
  const parentThumbnailColumns = isIncluded('thumbnail')
    ? includeParents.map((scope) => createThumbnailColumn(scope))
    : []
  const parentLinkColumns = includeLinks
    ? includeParents.flatMap((scope) => createLinkColumns(scope))
    : []
  const parentAttributeScopes = new Set(
    includeParents.filter((scope) => {
      const definitions = parentColumnDefinitions.filter((definition) => definition.scope === scope)
      return (
        definitions.length === 0 ||
        definitions.some((definition) => definition.includeAttributes !== false)
      )
    }),
  )
  const parentAttributeColumns = includeParents
    .filter((scope) => parentAttributeScopes.has(scope))
    .flatMap((scope) =>
      attribs.flatMap((attrib) => {
        if (attrib.scope && !attrib.scope.includes(scope)) return []
        // the server sorts by the attributes of the folder only (folderAttrib.*)
        const sortable =
          scope === 'folder' &&
          !isMultiSelectAttribute(attrib) &&
          canSort(getScopedColumnId(scope, attrib.name, true))
        return [createParentAttributeColumn(attrib, scope, sortable)]
      }),
    )

  return [
    ...staticColumns,
    ...parentThumbnailColumns,
    ...genericParentColumns,
    ...configuredParentColumns,
    ...attributeColumns,
    ...parentAttributeColumns,
    ...linkColumns,
    ...parentLinkColumns,
  ]
}

export default buildTreeTableColumns

export const getValueIdType = (
  row: Row<TableRow>,
  field: string,
  nestedField?: 'attrib' | 'links' | 'subtasks' | 'latestComments',
): {
  value: any
  id: string
  type: string
} => {
  // Group rows are synthetic rows. They have a name for the group header, but
  // do not have an entity whose fields can be read or edited.
  if (row.original.group) {
    return {
      value: field === 'name' ? row.original.primary.name : undefined,
      id: row.original.id,
      type: 'group',
    }
  }

  // A column can point at the primary entity or at one of its related entities
  // (for example, a product row can expose fields from its featured version).
  const { scope, field: scopedField, isAttrib } = parseScopedColumnId(field)
  const scopedEntity = getScopedEntity(row.original, scope)
  const entity = scopedEntity || row.original.primary

  // Keep the related entities available separately because they are also used
  // by fields that are stored on the row's parents rather than in the scope.
  const versionEntity = getVersionEntity(row.original)
  const productEntity = getProductEntity(row.original)

  const isProductRow = row.original.primary.entityType === 'product'
  const isVersionField =
    scope === 'primary' && !isAttrib && ['author', 'version', 'versionName'].includes(scopedField)
  const isProductField = scope === 'primary' && !isAttrib && scopedField === 'product'

  // Determine if the current field is the product type of a version's primary entity.
  const isVersionPrimaryProductType =
    scope === 'primary' &&
    !isAttrib &&
    scopedField === 'subType' &&
    row.original.primary.entityType === 'version'

  // Most values come from the scoped entity. Start there, then redirect to a
  // related entity only when the requested field requires it. The order is
  // intentional: regular version fields take precedence over product fields,
  // which take precedence over the product-comments redirect.
  let valueEntity = entity

  if (isVersionField && versionEntity) {
    // Author, version number, and version name come from the featured version.
    valueEntity = versionEntity
  } else if (isVersionPrimaryProductType && productEntity) {
    // Versions expose their product type through the product parent.
    valueEntity = productEntity
  } else if (isProductField && productEntity) {
    // The product column displays the product parent of the current row.
    valueEntity = productEntity
  } else if (nestedField === 'latestComments' && isProductRow && versionEntity) {
    // Product comments are normally read from the featured version.
    valueEntity = versionEntity
  }

  let value: any

  // Nested fields are requested by widgets and are not regular entity fields.
  // Resolve them first so they do not fall through to scoped field lookup.
  if (nestedField === 'attrib') {
    value = getScopedValue(row.original, scope, scopedField, true)
  } else if (nestedField === 'links') {
    value = valueEntity.links?.[scopedField.replace(/^link_/, '')]
  } else if (nestedField === 'subtasks') {
    value = valueEntity.entityType === 'task' ? valueEntity.subtasks : undefined
  } else if (nestedField === 'latestComments') {
    // Products show comments from their featured version. Product comments
    // remain a fallback for rows where that version has no comments.
    value = isProductRow
      ? versionEntity?.latestComments || row.original.primary.latestComments
      : entity.latestComments
  } else if (field === 'folder') {
    // Folder and product columns display parent entities rather than a field
    // on the current scoped entity.
    value = row.original.parents?.folder?.label || row.original.parents?.folder?.name
  } else if (field === 'product') {
    value = productEntity?.label || productEntity?.name
  } else if (valueEntity === entity) {
    // The normal case: read the requested field from the selected scope.
    value = getScopedValue(row.original, scope, scopedField, isAttrib)
  } else {
    // A redirected value (such as a version field on a product row) must be
    // read using the entity's actual scope, not the original column scope.
    const valueScope = valueEntity.entityType === 'version' ? 'version' : 'product'
    value = getScopedValue(row.original, valueScope, scopedField, isAttrib)
  }

  // The returned id and type identify the entity that owns the value. Widgets
  // use them for updates, links, and deciding which entity-specific UI to show.
  return { value, id: row.id, type: valueEntity.entityType }
}
