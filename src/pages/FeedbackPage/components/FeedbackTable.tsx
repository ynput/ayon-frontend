import { useCallback, useEffect, useMemo, useState, KeyboardEvent } from 'react'
import type { ColumnDef, ExpandedState, SortingState } from '@tanstack/react-table'
import { Icon } from '@ynput/ayon-react-components'
import { ListTable } from '@shared/containers'
import {
  buildGroupedData,
  type ListTableGroupRow,
} from '@shared/containers/ListTable/utils/buildGroupedData'
import UserImage from '@shared/components/UserImage'
import { markdownToPlainText } from '@shared/components/MarkdownEditor'
import ActivityDate from '@shared/containers/Feed/components/ActivityDate'
import { getEntityTypeIcon } from '@shared/util'
import type { FeedbackComment } from '@/services/feedback/getFeedbackComments'
import type { FeedbackViewSettings } from '../hooks/useFeedbackViewSettings'
import {
  getAuthorLabel,
  getCategoryName,
  getCommentPath,
  groupComments,
  type FeedbackGroupBy,
} from '../feedbackHelpers'
import * as Styled from './FeedbackTable.styled'

type Row = FeedbackComment | ListTableGroupRow<FeedbackComment>

const isComment = (row: Row): row is FeedbackComment => 'activityId' in row

const buildColumns = (
  showProject: boolean,
  categoryColors: Record<string, string>,
  thumbnailHash: string,
): ColumnDef<Row>[] => [
  {
    id: 'entity',
    header: 'Entity',
    size: 220,
    accessorFn: (row) => (isComment(row) ? getCommentPath(row).join(' / ') : ''),
    cell: ({ row }) => {
      const comment = row.original
      if (!isComment(comment)) return null
      return (
        <>
          <Styled.EntityThumbnail
            projectName={comment.projectName}
            entityType={comment.entityType}
            entityId={comment.entityId}
            thumbnailHash={thumbnailHash}
            icon={getEntityTypeIcon(comment.entityType)}
            showBorder={false}
          />
          <span className="ellipsis">{getCommentPath(comment).join(' / ')}</span>
        </>
      )
    },
  },
  {
    id: 'body',
    header: 'Comment',
    size: 240,
    meta: { listTableGrow: true },
    accessorFn: (row) => (isComment(row) ? markdownToPlainText(row.body || '') : ''),
    cell: ({ getValue }) => <span className="ellipsis">{getValue() as string}</span>,
  },
  {
    id: 'author',
    header: 'Author',
    size: 150,
    accessorFn: (row) => (isComment(row) ? getAuthorLabel(row) : ''),
    cell: ({ row }) => {
      const comment = row.original
      if (!isComment(comment)) return null
      return (
        <>
          <UserImage name={comment.authorName} size={20} />
          <span className="ellipsis">{getAuthorLabel(comment)}</span>
        </>
      )
    },
  },
  {
    id: 'createdAt',
    header: 'Posted',
    size: 110,
    accessorFn: (row) => (isComment(row) ? row.createdAt : ''),
    cell: ({ getValue }) => {
      const createdAt = getValue() as string
      if (!createdAt) return null
      // as the feed says it ("Yesterday"), the exact time on hover
      return (
        <ActivityDate
          date={createdAt}
          exactTooltip
          style={{ marginLeft: 0, font: 'inherit', color: 'inherit' }}
        />
      )
    },
  },
  {
    id: 'category',
    header: 'Category',
    size: 120,
    accessorFn: (row) => (isComment(row) ? getCategoryName(row) ?? '' : ''),
    cell: ({ getValue }) => {
      const category = getValue() as string
      if (!category) return null
      return (
        <>
          <span className="dot" style={{ backgroundColor: categoryColors[category] }} />
          <span className="ellipsis">{category}</span>
        </>
      )
    },
  },
  {
    id: 'files',
    header: 'Files',
    size: 60,
    accessorFn: (row) => (isComment(row) ? row.files?.length ?? 0 : 0),
    cell: ({ getValue }) => {
      const count = getValue() as number
      if (!count) return null
      return (
        <>
          <Icon icon="attach_file" />
          {count}
        </>
      )
    },
  },
  ...(showProject
    ? [
        {
          id: 'project',
          header: 'Project',
          size: 140,
          accessorFn: (row: Row) => (isComment(row) ? row.projectName : ''),
          cell: ({ getValue }: { getValue: () => unknown }) => (
            <span className="ellipsis">{getValue() as string}</span>
          ),
        },
      ]
    : []),
]

// ListTable hides columns that have no default
const getDefaultColumnVisibility = (columns: ColumnDef<Row>[]) =>
  Object.fromEntries(columns.map((c) => [c.id as string, true]))

const getRowId = (row: Row) => (isComment(row) ? row.activityId : row.id)

// comments are read only here, replies and edits happen in the details panel
const noUpdate = () => {}

interface FeedbackTableProps {
  comments: FeedbackComment[]
  groupBy: FeedbackGroupBy
  selectedId: string | null
  onSelect: (id: string | null) => void
  onOpenViewer: (comment: FeedbackComment) => void
  categoryColors: Record<string, string>
  showProject: boolean
  thumbnailHash: string
  columnVisibility: FeedbackViewSettings['columnVisibility']
  onColumnVisibilityChange: (value: FeedbackViewSettings['columnVisibility']) => void
  columnSizing: FeedbackViewSettings['columnSizing']
  onColumnSizingChange: (value: FeedbackViewSettings['columnSizing']) => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => void
}

const FeedbackTable = ({
  comments,
  groupBy,
  selectedId,
  onSelect,
  onOpenViewer,
  categoryColors,
  showProject,
  thumbnailHash,
  columnVisibility,
  onColumnVisibilityChange,
  columnSizing,
  onColumnSizingChange,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: FeedbackTableProps) => {
  const columns = useMemo(
    () => buildColumns(showProject, categoryColors, thumbnailHash),
    [showProject, categoryColors, thumbnailHash],
  )
  const defaultColumnVisibility = useMemo(() => getDefaultColumnVisibility(columns), [columns])

  const [sorting, setSorting] = useState<SortingState>([])
  const [expanded, setExpanded] = useState<ExpandedState>(true)
  useEffect(() => setExpanded(true), [groupBy])

  // groups keep the order of their newest comment, as in the feed
  const data = useMemo<Row[]>(() => {
    if (groupBy === 'none') return comments
    const groups = groupComments(comments, groupBy)
    const order = new Map(
      groups.map((g, i) => [g.key, { value: g.key, label: g.label, sortIndex: i }]),
    )
    const keyOf = new Map(groups.flatMap((g) => g.comments.map((c) => [c.activityId, g.key])))
    return buildGroupedData<FeedbackComment>(
      comments,
      [groupBy],
      false,
      (_column, row) => [order.get(keyOf.get(row.activityId)!)],
      (columnId, groupKey, groupValue) => ({
        id: groupKey,
        __listTableGroup: true,
        __groupColumnId: columnId,
        __groupValue: groupValue,
        __groupKey: groupKey,
        subRows: [],
      }),
      () => undefined,
    )
  }, [comments, groupBy])

  const commentIds = useMemo(() => new Set(comments.map((c) => c.activityId)), [comments])
  const selectedRows = useMemo(() => (selectedId ? [selectedId] : []), [selectedId])
  // group rows can be selected too, they open nothing
  const handleSelectedRowsChange = useCallback(
    (ids: string[]) => onSelect(ids.find((id) => commentIds.has(id)) ?? null),
    [onSelect, commentIds],
  )

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== ' ' || !selectedId) return
    const comment = comments.find((c) => c.activityId === selectedId)
    if (!comment) return
    e.preventDefault()
    onOpenViewer(comment)
  }

  return (
    <Styled.Wrapper onKeyDown={handleKeyDown}>
      <ListTable<Row>
        variant="data"
        ariaLabel="Comments"
        data={data}
        columns={columns}
        defaultColumnVisibility={defaultColumnVisibility}
        getRowId={getRowId}
        editable={false}
        onUpdateRow={noUpdate}
        cellWrapper={null}
        enableExpanding={groupBy !== 'none'}
        expanded={expanded}
        onExpandedChange={setExpanded}
        enableSorting
        sorting={sorting}
        onSortingChange={setSorting}
        enableColumnVisibility
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={onColumnVisibilityChange}
        enableColumnResizing
        columnSizing={columnSizing}
        onColumnSizingChange={onColumnSizingChange}
        selectedRows={selectedRows}
        onSelectedRowsChange={handleSelectedRowsChange}
        scrollToSelection
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={fetchNextPage}
      />
    </Styled.Wrapper>
  )
}

export default FeedbackTable
