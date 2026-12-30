import InboxMessage from '../InboxMessage/InboxMessage'
import * as Styled from './Inbox.styled'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  Fragment,
  MouseEvent,
  KeyboardEvent,
} from 'react'
import clsx from 'clsx'
import InboxDetailsPanel from '../InboxDetailsPanel'
import Shortcuts from '@containers/Shortcuts'
import { InView } from 'react-intersection-observer'
import { toast } from 'react-toastify'
import { compareAsc } from 'date-fns'
// Queries
import { useGetInboxInfiniteInfiniteQuery } from '@queries/inbox/getInbox'
import { useGetProjectInboxInfinite } from '@queries/inbox/getProjectInbox'
import {
  useGetProjectsCategoriesQuery,
  useGetProjectsInfoQuery,
  type ManageInboxItemFilter,
} from '@shared/api'
// Components
import { Button } from '@ynput/ayon-react-components'
import { SplitterPanel } from '@shared/components/Splitter'
import EnableNotifications from '@components/EnableNotifications'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import ProjectsList from '@containers/ProjectsList/ProjectsList'
import type { ProjectsListHidden as Hidden } from '@shared/containers/ProjectsTable'
import { parseProjectFolderRowId } from '@shared/containers/ProjectsTable'
import InboxSearchFilter from '../components/InboxSearchFilter'
import { InboxDateDivider, getDayKey } from '@shared/components/InboxDateDivider'
// Hooks
import { useCreateContextMenu, type ContextMenuItemType } from '@shared/containers/ContextMenu'
import { useEntityActionsMenuItems, type ActionsMenuEntity } from '@shared/containers/Actions'
import useGroupMessages from '../hooks/useGroupMessages'
import useKeydown, { MESSAGE_ID_PREFIX } from '../hooks/useKeydown'
import useUpdateInboxMessage from '../hooks/useUpdateInboxMessage'
import useInboxRefresh from '../hooks/useInboxRefresh'
import useInboxProject from '../hooks/useInboxProject'
import useInboxViewSettings from '../hooks/useInboxViewSettings'
import {
  buildInboxFilter,
  getInboxActivityTypes,
  getInboxReferenceTypes,
} from '../util/inboxFilter'
import { useDetailsPanelContext, useGlobalContext } from '@shared/context'
import { getPlatformShortcutKey, KeyMode } from '@shared/util'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import { useAppDispatch, useAppSelector } from '@state/store'
// Types
import type {
  InboxFilter,
  InboxFilterArgs,
  GroupedMessage,
  PlaceholderMessage,
  InboxContextMenuItem,
  SelectModifiers,
} from '../types'
import type { InboxMessage as InboxMessageType } from '@/services/inbox/inboxTransform'

const placeholderMessages: PlaceholderMessage[] = Array.from({ length: 100 }, (_, i) => ({
  activityId: `placeholder-${i}`,
  folderName: 'Loading...',
  thumbnail: { icon: 'folder' },
  read: false,
  isPlaceholder: true,
}))

const filters: Record<InboxFilter, InboxFilterArgs> = {
  important: { active: true, important: true },
  other: { active: true, important: false },
  cleared: { active: false, important: null },
}

// the panel is a picker here, so every project/folder management action is hidden
const HIDDEN_PROJECT_ACTIONS: Hidden = {
  'add-project': true,
  'archive-project': true,
  'delete-project': true,
  'move-project': true,
  'create-folder': true,
  'rename-folder': true,
  'edit-folder': true,
  'delete-folder': true,
  'edit-label': true,
}

interface InboxProps {
  filter: InboxFilter
}

const Inbox = ({ filter }: InboxProps) => {
  const dispatch = useAppDispatch()
  const { setHighlightedActivities } = useDetailsPanelContext()
  const {
    projects: { all: projects },
    isLoading: globalIsLoading,
    error: globalError,
  } = useGlobalContext()

  // get all project names
  const user = useAppSelector((state) => state.user.name)
  const isGuest = useAppSelector((state) => state.user?.data?.isGuest)

  const filterArgs = filters[filter] || filters.important
  const isActive = filterArgs.active
  const isImportant = filterArgs.important

  const {
    filter: inboxFilter,
    onUpdateFilter,
    // the only filter that works without a project, so it is a toolbar toggle, not a chip
    unreadOnly: showUnreadOnly,
    onUpdateUnreadOnly,
    isLoadingViews,
  } = useInboxViewSettings()

  // guests get no project mode: the activities resolver rejects projects they cannot access
  const [selectedProject, setSelectedProject] = useInboxProject({ enabled: !isGuest })
  const isProjectMode = !!selectedProject

  // chips only reach the query in project mode, the unread toggle narrows both
  const isChipFiltered = isProjectMode && !!inboxFilter?.conditions?.length
  const isFiltered = isChipFiltered || (isActive && showUnreadOnly)

  const projectArgs = useMemo(
    () => ({
      projectName: selectedProject as string,
      userName: user,
      referenceTypes: getInboxReferenceTypes(inboxFilter, isImportant),
      activityTypes: getInboxActivityTypes(inboxFilter),
      filter: buildInboxFilter({
        userName: user,
        isActive,
        isImportant,
        isUnread: isActive && showUnreadOnly,
        uiFilter: inboxFilter,
      }),
      active: isActive,
      important: isImportant,
    }),
    [selectedProject, user, inboxFilter, isActive, isImportant, showUnreadOnly],
  )

  // a renamed project or a folder row id would 404 the query
  const isKnownProject = !!selectedProject && projects.some((p) => p.name === selectedProject)

  // both queries are skipped in this window, so it has to read as loading, not as empty
  const isResolvingProject = isProjectMode && !isKnownProject && !globalError.projects

  // a failed project list is empty too, so only a loaded list may clear the selection
  useEffect(() => {
    if (!selectedProject || globalIsLoading.projects || globalError.projects) return
    if (!isKnownProject) setSelectedProject(null)
  }, [
    selectedProject,
    isKnownProject,
    globalIsLoading.projects,
    globalError.projects,
    setSelectedProject,
  ])

  // null, not false: false would ask the resolver for read messages only
  const unreadArg = isActive && showUnreadOnly ? true : null

  const globalArgs = useMemo(
    () => ({ active: isActive, important: isImportant, unread: unreadArg }),
    [isActive, isImportant, unreadArg],
  )

  // querying before the view loads fetches a cross-project inbox that is thrown away
  const globalQuery = useGetInboxInfiniteInfiniteQuery(globalArgs, {
    skip: isProjectMode || isLoadingViews,
  })
  const projectQuery = useGetProjectInboxInfinite(projectArgs, {
    skip: !isKnownProject || isLoadingViews,
  })

  const activeQuery = isProjectMode ? projectQuery : globalQuery

  const {
    isLoading: isLoadingInbox,
    isFetching: isFetchingInbox,
    isUninitialized,
    currentData,
    error: errorInbox,
    refetch,
    data,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = activeQuery

  const pages = data?.pages
  const messages = useMemo(() => (pages || []).flatMap((page) => page.messages), [pages])
  const projectNames = useMemo(
    () => [...new Set((pages || []).flatMap((page) => page.projectNames))],
    [pages],
  )

  // load more messages
  const handleLoadMore = () => {
    if (!hasNextPage || isFetchingNextPage || !messages.length) return
    fetchNextPage()
  }

  // in project mode the info is needed even when the filtered list comes back empty
  const infoProjectNames = isProjectMode ? [selectedProject as string] : projectNames

  // anatomy is one request per listed project and nothing here reads it
  const { data: projectsInfo = {} } = useGetProjectsInfoQuery(
    { projects: infoProjectNames, anatomy: false },
    { skip: isLoadingInbox || !infoProjectNames?.length },
  )

  // fetched once for the whole list, the rows only look their categories up
  const { data: projectsCategories = {} } = useGetProjectsCategoriesQuery(
    { projects: infoProjectNames },
    { skip: isLoadingInbox || !infoProjectNames?.length },
  )

  const handleUpdateMessages = useUpdateInboxMessage({
    isActive,
    isImportant: isImportant ?? false,
  })

  //   now sort the messages by createdAt using the compare function
  const messagesSortedByDate = useMemo(
    () =>
      [...messages].sort((a, b) =>
        isActive ? compareAsc(new Date(b.createdAt as string), new Date(a.createdAt as string)) : 0,
      ),
    [messages, isActive],
  )

  // group messages of same entity and type together
  const groupedMessages = useGroupMessages({ messages: messagesSortedByDate, currentUser: user })

  const [selected, setSelected] = useState<string[]>([])
  const lastSelectedIndexRef = useRef<number>(-1)

  const listRef = useRef<HTMLUListElement>(null)

  // when tab changes, focus the first message and clear selected
  // we do this so that keyboard navigation works right away
  useEffect(() => {
    setSelected([])
    // reset the shift-range anchor so it can't point at a stale row in the new list
    lastSelectedIndexRef.current = -1
    if (!listRef.current || isLoadingInbox) return

    // a day divider can be the first child, and it takes no focus
    const firstMessage = listRef.current?.querySelector('.inbox-message') as HTMLElement | null
    firstMessage?.focus()
  }, [listRef, isLoadingInbox, filter, selectedProject])

  const handleProjectSelect = useCallback(
    (ids: string[]): void => {
      // clicking the selected row clears it, which returns to the cross-project inbox
      if (!ids.length) return setSelectedProject(null)
      // folder rows are group headers, their ids are not project names
      const projectName = ids.find((id) => !parseProjectFolderRowId(id))
      if (projectName) setSelectedProject(projectName)
    },
    [setSelectedProject],
  )

  const handleToggleReadMessage = (id: string): void => {
    // get all the messages in the group
    const group = groupedMessages.find((m) => m.activityId === id)
    // if no group is found, return
    if (!group) return
    // are all the messages in the group read?
    const allRead = group.messages.every((m) => m.read)
    // get all the reference ids of the messages
    const referenceIds = group.messages.map((m) => m.referenceId)

    // update the messages
    handleUpdateMessages(
      referenceIds,
      allRead ? 'unread' : 'read',
      group.projectName,
      false,
      allRead,
    )
  }

  const handleMessageSelect = (
    id: string,
    ids: string[] = [],
    modifiers?: SelectModifiers,
    rowIndex?: number,
  ): void => {
    if (id.includes('placeholder')) return

    // mouse/keyboard pass rowIndex; programmatic calls resolve it from the list
    const currentIndex =
      rowIndex !== undefined ? rowIndex : groupedMessages.findIndex((m) => m.activityId === id)

    let newSelection: string[]
    if (modifiers?.shiftKey && lastSelectedIndexRef.current >= 0) {
      const start = Math.min(lastSelectedIndexRef.current, currentIndex)
      const end = Math.max(lastSelectedIndexRef.current, currentIndex)
      newSelection = groupedMessages.slice(start, end + 1).map((m) => m.activityId)
    } else if (modifiers?.metaKey || modifiers?.ctrlKey) {
      newSelection = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]
      lastSelectedIndexRef.current = currentIndex
    } else {
      newSelection = selected.includes(id) ? [] : [id]
      lastSelectedIndexRef.current = currentIndex
    }

    setSelected(newSelection)

    if (newSelection.length !== 1) {
      setHighlightedActivities([])
      return
    }

    const message = groupedMessages.find((m) => m.activityId === newSelection[0])
    const group = message?.messages || []
    const unReadMessages = group.filter((m) => !m.read)
    const activityIds = group.map((m) => m.activityId)
    const idsToHighlight = activityIds.length > 0 ? activityIds : ids

    if (message?.activityType === 'comment' && idsToHighlight.length > 0) {
      setHighlightedActivities(idsToHighlight)
    } else {
      setHighlightedActivities([])
    }

    const idsToMarkAsRead = unReadMessages.map((m) => m.referenceId)
    if (idsToMarkAsRead.length > 0 && message) {
      handleUpdateMessages(idsToMarkAsRead, 'read', message.projectName, false, false)
    }
  }

  const resolveVersionJump = (versionId: string) => {
    const group = groupedMessages.find((g) => g.entityId === versionId)
    if (!group) return
    return () => {
      handleMessageSelect(group.activityId)
      const row = listRef.current?.querySelector(
        `#${MESSAGE_ID_PREFIX}${group.activityId}`,
      ) as HTMLElement | null
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      row?.focus({ preventScroll: true })
    }
  }

  // REFRESH INBOX
  const [refreshInbox, { isRefreshing }] = useInboxRefresh({
    isFetching: isFetchingInbox,
    isUninitialized,
    refetch,
    dispatch,
  })

  const [handleKeyDown, [usingKeyboard, setUsingKeyboard]] = useKeydown({
    messages: groupedMessages,
    onChange: handleMessageSelect,
    selected,
    listRef,
  })

  const clearMessages = async (
    id: string | null,
    messagesToClear: InboxMessageType[] = [],
    projectName: string,
    allMessages?: boolean,
    itemFilter?: ManageInboxItemFilter,
  ): Promise<void> => {
    if (id && selected.includes(id)) {
      // select next message in the list
      const selectedMessageIndex = groupedMessages.findIndex((m) => m.activityId === id)
      const nextMessage = groupedMessages[selectedMessageIndex + 1]
      if (nextMessage) handleMessageSelect(nextMessage.activityId)
      else setSelected([])
    } else if (!id) setSelected([])

    const idsToClear = allMessages ? [] : messagesToClear.map((m) => m.referenceId)
    const isRead = messagesToClear.every((m) => m.read)
    const status = isActive ? 'inactive' : 'unread'

    handleUpdateMessages(idsToClear, status, projectName, true, isRead, allMessages, itemFilter)
  }

  const handleClearMessage = (id: string): void => {
    // find the group message with id
    const group = groupedMessages.find((g) => g.activityId === id)
    if (!group) return

    clearMessages(id, group.messages, group.projectName)
  }

  const getSelectedGroups = (): GroupedMessage[] =>
    selected
      .map((sid) => groupedMessages.find((g) => g.activityId === sid))
      .filter((g): g is GroupedMessage => Boolean(g))

  // handleUpdateMessages is per-project, so bulk actions must group referenceIds by project
  const groupReferenceIdsByProject = (
    groups: GroupedMessage[],
  ): Record<string, { ids: string[]; reads: boolean[] }> => {
    const byProject: Record<string, { ids: string[]; reads: boolean[] }> = {}
    for (const group of groups) {
      if (!byProject[group.projectName]) byProject[group.projectName] = { ids: [], reads: [] }
      for (const m of group.messages) {
        byProject[group.projectName].ids.push(m.referenceId)
        byProject[group.projectName].reads.push(m.read)
      }
    }
    return byProject
  }

  const clearGroups = (groups: GroupedMessage[]): Promise<void>[] => {
    const status = isActive ? 'inactive' : 'unread'
    const byProject = groupReferenceIdsByProject(groups)
    return Object.entries(byProject).map(([projectName, { ids, reads }]) =>
      handleUpdateMessages(ids, status, projectName, true, reads.every(Boolean)),
    )
  }

  const clearSelected = (): void => {
    const groups = getSelectedGroups()
    if (!groups.length) return

    clearGroups(groups)
    setSelected([])
    lastSelectedIndexRef.current = -1
  }

  const toggleReadSelected = (): void => {
    const groups = getSelectedGroups()
    if (!groups.length) return

    const allRead = groups.every((g) => g.read)
    const byProject = groupReferenceIdsByProject(groups)
    Object.entries(byProject).forEach(([projectName, { ids }]) => {
      handleUpdateMessages(ids, allRead ? 'unread' : 'read', projectName, false, allRead)
    })
  }

  const handleClearAll = async (onlyRead = false): Promise<void> => {
    let promises: Promise<void>[] = []
    let clearedCount = 0

    // the unread toggle hides exactly the rows Clear read targets, so it keeps the backend path
    const isNarrowed = onlyRead ? isChipFiltered : isFiltered

    if (isNarrowed) {
      // the backend cannot see the chip filters, so name the messages instead
      // read rows leave one by one, the same as the itemFilter path, so a group can split
      const groupsToClear = onlyRead
        ? groupedMessages
            .map((g) => ({ ...g, messages: g.messages.filter((m) => m.read) }))
            .filter((g) => g.messages.length)
        : groupedMessages
      if (!groupsToClear.length) return
      clearedCount = groupsToClear.reduce((sum, g) => sum + g.messages.length, 0)
      promises = clearGroups(groupsToClear)
      setSelected([])
      lastSelectedIndexRef.current = -1
    } else {
      const projectsToClear = isProjectMode
        ? [selectedProject as string]
        : projects.map((p) => p.name)
      // active+important keep the tab split: without them the backend clears every reference
      // of the user in the project, including the other tab and already cleared rows
      const itemFilter: ManageInboxItemFilter = {
        active: isActive,
        // the cleared tab holds both splits, so it must not constrain important
        ...(isImportant !== null && { important: isImportant }),
        ...(onlyRead && { read: true }),
      }
      promises = projectsToClear.map((project) =>
        clearMessages(null, [], project, true, itemFilter),
      )
    }

    try {
      await Promise.all(promises)
      if (isNarrowed)
        toast.success(`${isActive ? 'Cleared' : 'Uncleared'} ${clearedCount} messages`)
      else if (!isActive) toast.success('All messages uncleared')
      else toast.success(onlyRead ? 'Read messages cleared' : 'All messages cleared')
    } catch (error) {
      console.error(error)
    }
  }

  // currentData, not isFetching: it is undefined only while a new cache key loads, so a
  // websocket refetch or pagination keeps the list on screen
  const isLoadingAny =
    isLoadingViews || isResolvingProject || (isFetchingInbox && !currentData) || isRefreshing

  // Cast placeholder messages to satisfy GroupedMessage shape for rendering
  const messagesData = isLoadingAny
    ? (placeholderMessages as unknown as GroupedMessage[])
    : groupedMessages

  // the cleared tab is not sorted by date, so day dividers would be meaningless there
  const showDayDividers = isActive && !isLoadingAny

  // the inline button on any selected row acts on the whole selection
  const isMultiSelected = selected.length > 1
  const clearVerb = isActive ? 'Clear' : 'Unclear'
  const hasReadMessages = messages.some((m) => m.read)

  const getHoveredMessageId = (e: MouseEvent | KeyboardEvent, closest = ''): string | null => {
    // get the message list item
    const target = (e.target as HTMLElement).closest('.inbox-message' + closest)
    if (!target) return null
    // check target has id 'message-{id}` and extract the id
    const [type, id] = target.id.split('-')
    if (type !== 'message' || !id) return null

    return id
  }

  const handleReadShortcut = (e: MouseEvent | KeyboardEvent): void => {
    if (selected.length > 1) {
      toggleReadSelected()
      return
    }

    const id = getHoveredMessageId(e)
    if (!id) return

    handleToggleReadMessage(id)
  }

  const handleClearShortcut = (e: MouseEvent | KeyboardEvent): void => {
    const id = getHoveredMessageId(e, '.clearable')

    // a hovered row outside the selection is cleared on its own, like its button
    if (id && !selected.includes(id)) return handleClearMessage(id)
    if (selected.length > 1) return clearSelected()
    if (id) handleClearMessage(id)
  }

  const buildActionsItems = useEntityActionsMenuItems()
  // the web actions of the entities the messages are about
  const buildGroupsActionsItems = (groups: GroupedMessage[]) =>
    buildActionsItems(
      groups.map(({ entityId, entityType, entitySubType, projectName }) => ({
        id: entityId ?? '',
        projectName,
        entityType: entityType as ActionsMenuEntity['entityType'],
        subType: entitySubType,
      })),
    )

  const contextMenu = (
    id: string,
    isMulti = false,
  ): (InboxContextMenuItem | ContextMenuItemType | undefined)[] => {
    if (isMulti) {
      const groups = getSelectedGroups()
      const allRead = groups.every((g) => g.read)
      return [
        {
          id: 'clear',
          label: `${isActive ? 'Clear' : 'Unclear'} ${selected.length}`,
          icon: isActive ? 'done' : 'replay',
          shortcut: 'c',
          command: clearSelected,
        },
        {
          id: allRead ? 'unread' : 'read',
          label: allRead ? 'Mark as unread' : 'Mark as read',
          icon: allRead ? 'mark_email_unread' : 'drafts',
          disabled: !isActive,
          shortcut: 'x',
          command: toggleReadSelected,
        },
        { id: 'divider' },
        ...buildGroupsActionsItems(groups),
      ]
    }

    // find the group message with id
    const group = groupedMessages.find((g) => g.activityId === id)

    if (!group) return []
    const referenceIds = group.messages.map((m) => m.referenceId)
    const isRead = group.read

    return [
      {
        id: 'clear',
        label: isActive ? 'Clear' : 'Unclear',
        icon: isActive ? 'done' : 'replay',
        shortcut: 'c',
        command: () => clearMessages(id, group.messages, group.projectName),
      },
      {
        id: isRead ? 'unread' : 'read',
        label: isRead ? 'Mark as unread' : 'Mark as read',
        icon: isRead ? 'mark_email_unread' : 'drafts',
        disabled: !isActive,
        shortcut: 'x',
        command: () =>
          handleUpdateMessages(
            referenceIds,
            isRead ? 'unread' : 'read',
            group.projectName,
            false,
            isRead,
          ),
      },
      { id: 'divider' },
      ...buildGroupsActionsItems([group]),
    ]
  }

  const [ctxMenuShow] = useCreateContextMenu([])

  const handleContextMenu = (e: MouseEvent<HTMLLIElement>): void => {
    // get id from the target
    const target = (e.target as HTMLElement).closest('li')
    const id = target?.id.split('-')[1]

    if (!id) return

    // keep the multi-selection when right-clicking a row that is part of it
    const isMulti = selected.length > 1 && selected.includes(id)
    if (!isMulti) {
      setSelected([id])
      // move the shift-range anchor to the right-clicked row so a following shift-select is correct
      lastSelectedIndexRef.current = groupedMessages.findIndex((m) => m.activityId === id)
    }

    // open context menu
    ctxMenuShow(e, contextMenu(id, isMulti))
  }

  const shortcuts = useMemo(
    () => [
      {
        key: 'c',
        action: handleClearShortcut,
        closest: '.inbox-message',
      },
      {
        key: 'C',
        action: () => handleClearAll(),
      },
      {
        key: 'x',
        action: handleReadShortcut,
        closest: '.inbox-message',
        disabled: !isActive,
      },
      {
        key: 'r',
        action: refreshInbox,
      },
    ],
    [handleClearShortcut, handleClearAll, handleReadShortcut, isActive, refreshInbox],
  )

  return (
    <>
      {/* @ts-expect-error - Shortcuts component has complex typing */}
      <Shortcuts shortcuts={shortcuts} deps={[messagesData, selected]} />
      <Styled.InboxSection direction="row">
        <Styled.ProjectsSplitter
          stateKey="inbox-projects-splitter"
          stateStorage="local"
          style={{ width: '100%', height: '100%' }}
          className={clsx({ 'no-projects': isGuest })}
        >
          <SplitterPanel size={18} style={{ minWidth: 180 }}>
            <ProjectsList
              selection={selectedProject ? [selectedProject] : []}
              onSelect={handleProjectSelect}
              allowEmptySelection
              hidden={HIDDEN_PROJECT_ACTIONS}
            />
          </SplitterPanel>
          <SplitterPanel size={82} style={{ overflow: 'hidden' }}>
            <Styled.MessagesColumn>
              <Styled.Tools>
                <InboxSearchFilter
                  filter={inboxFilter}
                  onChange={onUpdateFilter}
                  projectName={selectedProject}
                  isImportant={isImportant}
                  isLoading={isLoadingInbox || isLoadingViews}
                />
                {/* clearing a message also marks it read, so unread is meaningless on the cleared tab */}
                {isActive && (
                  <Button
                    icon="mark_email_unread"
                    selected={showUnreadOnly}
                    onClick={() => onUpdateUnreadOnly(!showUnreadOnly)}
                  >
                    Unread
                  </Button>
                )}
                <EnableNotifications />
                {isActive && (
                  <>
                    <Button
                      icon="drafts"
                      onClick={() => handleClearAll(true)}
                      disabled={!hasReadMessages}
                      data-tooltip={
                        isChipFiltered
                          ? 'Clears only the read messages matching the filters'
                          : 'Clears read messages, unread ones stay'
                      }
                    >
                      Clear read
                    </Button>
                    <Button
                      icon="done_all"
                      onClick={() => handleClearAll()}
                      disabled={!messages.length}
                      shortcut={{ children: getPlatformShortcutKey('c', [KeyMode.Shift]) }}
                      data-tooltip={
                        isFiltered ? 'Clears only the messages matching the filters' : undefined
                      }
                    >
                      Clear all
                    </Button>
                  </>
                )}
                <Button icon="refresh" onClick={refreshInbox} shortcut={{ children: 'R' }}>
                  Refresh
                </Button>
              </Styled.Tools>
              <DetailsPanelSplitter
                layout="horizontal"
                style={{ width: '100%' }}
                stateKey="inbox-splitter"
              >
                <SplitterPanel size={60} style={{ minWidth: 300, overflow: 'hidden' }}>
                  <Styled.MessagesList
                    ref={listRef}
                    onMouseMove={() => setUsingKeyboard(false)}
                    onKeyDown={handleKeyDown}
                    className={clsx({ isLoading: isLoadingInbox })}
                  >
                    {messagesData.map((group, i: number) => (
                      <Fragment key={group.activityId}>
                        {showDayDividers &&
                          !!getDayKey(group.date) &&
                          getDayKey(group.date) !== getDayKey(messagesData[i - 1]?.date) && (
                            <InboxDateDivider date={group.date as string} />
                          )}
                        <InboxMessage
                          rowIndex={i}
                          path={group.path}
                          type={group.activityType}
                          entityType={group.entityType ?? undefined}
                          entitySubType={group.entitySubType ?? undefined}
                          entityId={group.entityId ?? undefined}
                          projectName={group.projectName}
                          date={group.date}
                          timeOnly={showDayDividers}
                          userName={group.userName}
                          isRead={group.read || group.active}
                          unReadCount={group.unRead}
                          onSelect={handleMessageSelect}
                          isSelected={selected.includes(group.activityId)}
                          isMultiSelected={isMultiSelected && selected.includes(group.activityId)}
                          disableHover={usingKeyboard}
                          onClear={
                            isMultiSelected && selected.includes(group.activityId)
                              ? clearSelected
                              : () => handleClearMessage(group.activityId)
                          }
                          clearLabel={
                            isMultiSelected && selected.includes(group.activityId)
                              ? `${clearVerb} selection`
                              : clearVerb
                          }
                          clearIcon={isActive ? 'done' : 'replay'}
                          id={group.activityId}
                          ids={group.groupIds}
                          messages={group.messages}
                          changes={group.changes}
                          isPlaceholder={group.isPlaceholder}
                          projectsInfo={projectsInfo}
                          projectsCategories={projectsCategories}
                          isMultiple={group.isMultiple}
                          onContextMenu={handleContextMenu}
                          customBody={group.body}
                        />
                      </Fragment>
                    ))}
                    {hasNextPage && !isLoadingInbox && !!messages.length && (
                      <InView
                        onChange={(inView) => inView && handleLoadMore()}
                        rootMargin={'0px 0px 500px 0px'}
                        root={listRef.current}
                      >
                        <Styled.LoadMore onClick={handleLoadMore}>
                          {isFetchingInbox ? 'Loading more...' : 'Load more'}
                        </Styled.LoadMore>
                      </InView>
                    )}
                  </Styled.MessagesList>
                  {!isLoadingAny && (errorInbox || !messagesData.length) && (
                    <EmptyPlaceholder
                      icon="done_all"
                      message="All caught up, no messages to show"
                      error={errorInbox || globalError.projects}
                    />
                  )}
                </SplitterPanel>
                <SplitterPanel
                  size={40}
                  style={{ minWidth: 300, overflow: 'visible' }}
                  className="details"
                >
                  <InboxDetailsPanel
                    messages={messagesData}
                    selected={selected}
                    projectsInfo={projectsInfo}
                    onClose={() => setSelected([])}
                    resolveVersionJump={resolveVersionJump}
                  />
                </SplitterPanel>
              </DetailsPanelSplitter>
            </Styled.MessagesColumn>
          </SplitterPanel>
        </Styled.ProjectsSplitter>
      </Styled.InboxSection>
    </>
  )
}

export default Inbox
