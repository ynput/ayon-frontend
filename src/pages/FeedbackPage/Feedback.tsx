import { useCallback, useMemo, useState } from 'react'
import { SplitterPanel } from 'primereact/splitter'
import { Button, Dropdown } from '@ynput/ayon-react-components'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import { useGetProjectsCategoriesQuery, useGetProjectsInfoQuery } from '@shared/api'
import { useDetailsPanelContext, useScopedDetailsPanel } from '@shared/context'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import Shortcuts from '@containers/Shortcuts'
import { useAppDispatch } from '@state/store'
import { openViewer } from '@state/viewer'
import type { FeedbackComment, FeedbackCommentsArgs } from '@/services/feedback/getFeedbackComments'
import FeedbackSearchFilter from './components/FeedbackSearchFilter'
import FeedbackFeed from './components/FeedbackFeed'
import FeedbackTable from './components/FeedbackTable'
import FeedbackWindowPicker from './components/FeedbackWindowPicker'
import FeedbackDetailsPanel from './FeedbackDetailsPanel'
import useFeedbackViewSettings from './hooks/useFeedbackViewSettings'
import useFeedbackComments from './hooks/useFeedbackComments'
import {
  buildFeedbackFilter,
  getViewerArgs,
  getWindowBounds,
  getWindowRange,
  GROUP_BY_OPTIONS,
  type FeedbackGroupBy,
} from './feedbackHelpers'
import * as Styled from './Feedback.styled'

export type FeedbackSliceArgs = Pick<
  FeedbackCommentsArgs,
  'folderIds' | 'entityStatuses' | 'taskTypes' | 'productTypes' | 'authors'
>

interface FeedbackProps {
  projectNames: string[]
  // the studio view lists comments of several projects, so rows name their project
  isStudio?: boolean
  sliceArgs?: FeedbackSliceArgs
  isLoading?: boolean
}

const Feedback = ({ projectNames, isStudio = false, sliceArgs, isLoading }: FeedbackProps) => {
  const dispatch = useAppDispatch()
  const { setHighlightedActivities } = useDetailsPanelContext()
  const { setTab: setDetailsTab } = useScopedDetailsPanel('feedback')
  const settings = useFeedbackViewSettings()
  const { filter, window, range, groupBy, viewMode, onUpdate, isLoadingViews } = settings

  // whole days, so a preset's start stays the same (and the query cached) until the day
  // changes. Refresh also moves it when the day has changed
  const [refreshedAt, setRefreshedAt] = useState(() => new Date())
  const windowRange = useMemo(
    () => getWindowRange(window, range, refreshedAt),
    [window, range, refreshedAt],
  )
  // the comments do not carry their entity's thumbnail hash, and the thumbnail shows only with
  // one: the server reads it as a cache key, so the thumbnails are as new as the last refresh
  const thumbnailHash = String(refreshedAt.getTime())

  const args = useMemo<FeedbackCommentsArgs>(
    () => ({
      projectNames,
      ...sliceArgs,
      filter: buildFeedbackFilter(filter, getWindowBounds(window, windowRange)),
    }),
    [projectNames, sliceArgs, filter, window, windowRange],
  )

  const {
    comments,
    error,
    isFetching,
    currentData,
    refetch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useFeedbackComments(args, { skip: isLoadingViews || !!isLoading })

  // currentData is undefined only while new args load, so paging keeps the list on screen
  const isLoadingComments = isLoadingViews || !!isLoading || (isFetching && !currentData)

  const { data: projectsInfo = {} } = useGetProjectsInfoQuery(
    { projects: projectNames, anatomy: false },
    { skip: !projectNames.length },
  )
  const { data: projectsCategories } = useGetProjectsCategoriesQuery(
    { projects: projectNames },
    { skip: !projectNames.length },
  )
  const categoryColors = useMemo(() => {
    const colors: Record<string, string> = {}
    Object.values(projectsCategories || {}).forEach((list) =>
      list.forEach((c) => (colors[c.name] ??= c.color)),
    )
    return colors
  }, [projectsCategories])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectedComment = comments.find((c) => c.activityId === selectedId)

  const handleSelect = useCallback(
    (id: string | null) => {
      setSelectedId(id)
      setHighlightedActivities(id ? [id] : [])
      // the highlighted comment is in the Activity tab
      if (id) setDetailsTab('feed')
    },
    [setHighlightedActivities, setDetailsTab],
  )

  const handleOpenViewer = useCallback(
    (comment: FeedbackComment) => {
      const viewerArgs = getViewerArgs(comment)
      if (viewerArgs) dispatch(openViewer({ ...viewerArgs, quickView: true }))
    },
    [dispatch],
  )

  const handleRefresh = useCallback(() => {
    setRefreshedAt(new Date())
    refetch()
  }, [refetch])

  const shortcuts = useMemo(() => [{ key: 'r', action: handleRefresh }], [handleRefresh])

  const groupOptions = GROUP_BY_OPTIONS.filter((o) => isStudio || !o.studioOnly)

  const pagingProps = {
    hasNextPage: !!hasNextPage,
    isFetchingNextPage,
    fetchNextPage: () => void fetchNextPage(),
  }

  const isEmpty = !isLoadingComments && (!!error || !comments.length)

  return (
    <Styled.Column>
      {/* @ts-expect-error - Shortcuts component has complex typing */}
      <Shortcuts shortcuts={shortcuts} deps={[handleRefresh]} />
      <Styled.Tools>
        <FeedbackSearchFilter
          filter={filter}
          onChange={(value) => onUpdate({ filter: value })}
          projectNames={projectNames}
          isLoading={isLoadingViews}
        />
        <FeedbackWindowPicker
          window={window}
          range={windowRange}
          onChange={(nextWindow, nextRange) => onUpdate({ window: nextWindow, range: nextRange })}
        />
        <Dropdown
          className="group-by"
          options={groupOptions}
          value={[groupBy]}
          onChange={(value) => onUpdate({ groupBy: value[0] as FeedbackGroupBy })}
          dataKey="value"
          labelKey="label"
        />
        <Styled.ViewSwitch>
          <Button
            icon="forum"
            variant="text"
            selected={viewMode === 'feed'}
            onClick={() => onUpdate({ viewMode: 'feed' })}
            data-tooltip="Feed"
          />
          <Button
            icon="table_rows"
            variant="text"
            selected={viewMode === 'table'}
            onClick={() => onUpdate({ viewMode: 'table' })}
            data-tooltip="Table"
          />
        </Styled.ViewSwitch>
        <Button icon="refresh" onClick={handleRefresh} shortcut={{ children: 'R' }}>
          Refresh
        </Button>
      </Styled.Tools>
      <DetailsPanelSplitter
        layout="horizontal"
        style={{ width: '100%' }}
        stateKey="feedback-splitter"
      >
        <SplitterPanel size={60} style={{ minWidth: 300, overflow: 'hidden' }}>
          <Styled.Content>
            {!isLoadingComments &&
              (viewMode === 'table' ? (
                <FeedbackTable
                  comments={comments}
                  groupBy={groupBy}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  onOpenViewer={handleOpenViewer}
                  categoryColors={categoryColors}
                  showProject={isStudio}
                  thumbnailHash={thumbnailHash}
                  columnVisibility={settings.columnVisibility}
                  onColumnVisibilityChange={(value) => onUpdate({ columnVisibility: value })}
                  columnSizing={settings.columnSizing}
                  onColumnSizingChange={(value) => onUpdate({ columnSizing: value })}
                  {...pagingProps}
                />
              ) : (
                <FeedbackFeed
                  comments={comments}
                  groupBy={groupBy}
                  selectedId={selectedId}
                  onSelect={handleSelect}
                  onOpenViewer={handleOpenViewer}
                  projectsInfo={projectsInfo}
                  showProject={isStudio}
                  thumbnailHash={thumbnailHash}
                  {...pagingProps}
                />
              ))}
            {isLoadingComments && (
              <EmptyPlaceholder icon="hourglass_empty" message="Loading comments..." />
            )}
            {isEmpty && (
              <EmptyPlaceholder
                icon="chat"
                message={
                  projectNames.length
                    ? 'No comments match the filters in this time window'
                    : 'Select a project to see its comments'
                }
                error={error}
              />
            )}
          </Styled.Content>
        </SplitterPanel>
        <SplitterPanel size={40} style={{ minWidth: 300, overflow: 'visible' }} className="details">
          <FeedbackDetailsPanel
            comment={selectedComment}
            projectsInfo={projectsInfo}
            onClose={() => handleSelect(null)}
          />
        </SplitterPanel>
      </DetailsPanelSplitter>
    </Styled.Column>
  )
}

export default Feedback
