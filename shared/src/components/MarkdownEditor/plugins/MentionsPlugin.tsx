import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { upperFirst } from 'lodash'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import {
  LexicalTypeaheadMenuPlugin,
  MenuOption,
  type MenuTextMatch,
} from '@lexical/react/LexicalTypeaheadMenuPlugin'
import {
  $createTextNode,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_NORMAL,
  type TextNode,
} from 'lexical'
import { mergeRegister } from '@lexical/utils'
import { Icon } from '@ynput/ayon-react-components'
import UserImage from '../../UserImage'
import { $createMentionNode } from '../nodes/MentionNode'
import type {
  MentionItem,
  MentionPlacement,
  MentionSource,
  MentionTrigger,
  MentionTriggerConfig,
} from '../types'
import * as Styled from '../MarkdownEditor.styled'
import SuggestionMenu from './SuggestionMenu'
import { $isSelectionInCode } from './selectionHelpers'
import { INSERT_MENTION_TRIGGER_COMMAND } from './MentionsPluginHelpers'
import { getRequestErrorString } from '@shared/util'

const ALL_TRIGGERS: MentionTrigger[] = ['@', '@@', '@@@']

const DEFAULT_CONFIG: Record<MentionTrigger, MentionTriggerConfig> = {
  '@': {
    title: '@ Users & Teams',
    noun: 'user',
    filters: [
      { id: 'user', icon: 'person', tooltip: 'Filter users' },
      { id: 'team', icon: 'group', tooltip: 'Filter teams' },
    ],
  },
  '@@': { title: '@@ Versions', noun: 'version' },
  '@@@': { title: '@@@ Tasks', noun: 'task' },
}

// wait for typing to pause before searching beyond the given options
const SEARCH_DEBOUNCE_MS = 250
// shorter searches match too much to be useful
const MIN_SEARCH_LENGTH = 2
// slots of the limit kept for search results when the given options would fill it
const MIN_SEARCH_SLOTS = 2

const getItemKey = (item: MentionItem) => `${item.type}:${item.id}`

// `@`, `@@` or `@@@` at the start of a word followed by the search, words separated by single
// spaces: `@john smith`, `@sh010 render v3`
const MENTION_REGEX = /(^|[\s([{"'])(@{1,3})((?:[^\s@]+(?: [^\s@]+)* ?)?)$/
const MAX_QUERY_LENGTH = 75

class MentionMenuOption extends MenuOption {
  item: MentionItem
  constructor(item: MentionItem, index: number) {
    super(`${item.type}:${item.id}:${index}`)
    this.item = item
  }
}

interface MentionsPluginProps {
  source: MentionSource
  // DOM element the picker is rendered in, defaults to document.body
  menuParent?: HTMLElement
  // inline: at the caret, top: across the top of the editor (for chat inputs at the bottom of the page)
  placement?: MentionPlacement
}

const MentionsPlugin = ({ source, menuParent, placement = 'inline' }: MentionsPluginProps) => {
  const [editor] = useLexicalComposerContext()
  const [query, setQuery] = useState<string | null>(null)
  const [filter, setFilter] = useState<string | null>(null)
  // set by the trigger function, which knows how many @ were typed
  const triggerRef = useRef<MentionTrigger>('@')
  const [trigger, setTrigger] = useState<MentionTrigger>('@')

  const triggers = source.triggers ?? ALL_TRIGGERS
  const limit = source.limit ?? (placement === 'top' ? 8 : 5)

  const triggerFn = useCallback(
    (text: string): MenuTextMatch | null => {
      // no mentions while writing code
      if ($isSelectionInCode()) return null
      const match = MENTION_REGEX.exec(text)
      if (!match || match[3].length > MAX_QUERY_LENGTH) return null
      const typed = match[2] as MentionTrigger
      if (!triggers.includes(typed)) return null
      triggerRef.current = typed
      return {
        leadOffset: match.index + match[1].length,
        matchingString: match[3],
        replaceableString: match[2] + match[3],
      }
    },
    [triggers.join()],
  )

  const handleQueryChange = useCallback((matchingString: string | null) => {
    setQuery(matchingString)
    if (matchingString === null) {
      setFilter(null)
      return
    }
    setTrigger((prev) => {
      if (prev !== triggerRef.current) setFilter(null)
      return triggerRef.current
    })
  }, [])

  const config: MentionTriggerConfig = { ...DEFAULT_CONFIG[trigger], ...source.config?.[trigger] }
  const error = query !== null ? source.getError?.(trigger) : null

  // search beyond the given options, debounced, only the latest search is shown
  const search = source.search
  const searchText = query?.trim().toLowerCase() ?? ''
  const searchScope = `${trigger}|${filter ?? ''}`
  const [searchResult, setSearchResult] = useState<{
    // the search it came from: another project's search has its own results
    search: NonNullable<MentionSource['search']>
    key: string
    scope: string
    text: string
    items: MentionItem[]
    error?: string
  } | null>(null)
  const lastResult = searchResult?.search === search ? searchResult : null
  // every word has to match, so more words find nothing once fewer found nothing (e.g. a
  // sentence typed after an unpicked `@name`). Only whole words: `v1` and `v12` are different
  // versions, and commas search alternatives.
  const isNarrowingEmpty =
    !!lastResult &&
    !lastResult.error &&
    !lastResult.items.length &&
    lastResult.scope === searchScope &&
    searchText.startsWith(`${lastResult.text} `) &&
    !searchText.includes(',')
  const searchKey =
    search && !error && !isNarrowingEmpty && searchText.length >= MIN_SEARCH_LENGTH
      ? `${searchScope}|${searchText}`
      : null

  useEffect(() => {
    if (!search || !searchKey) return
    // aborted when the text changes, the picker closes or the editor unmounts
    const controller = new AbortController()
    const timer = setTimeout(() => {
      search({ trigger, search: searchText, filter }, controller.signal)
        .then(
          (items) => ({ items }),
          (err) => ({ items: [], error: getRequestErrorString(err) || 'Search failed' }),
        )
        .then(
          (result) =>
            !controller.signal.aborted &&
            setSearchResult({
              search,
              key: searchKey,
              scope: searchScope,
              text: searchText,
              ...result,
            }),
        )
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [search, searchKey, searchScope, trigger, searchText, filter])

  const searchItems = isNarrowingEmpty
    ? []
    : lastResult?.key === searchKey
    ? lastResult.items
    : null
  const searchError = lastResult?.key === searchKey ? lastResult.error : undefined
  const isSearching = !!searchKey && !searchItems

  const options = useMemo(() => {
    if (query === null || error) return []
    const given = source.getOptions({ trigger, search: searchText, filter })
    // search results not given already fill the limit after the given options,
    // keeping at least `MIN_SEARCH_SLOTS`
    const listed = new Set(given.map(getItemKey))
    const found = (searchItems ?? []).filter((item) => !listed.has(getItemKey(item)))
    const givenSlots = found.length
      ? Math.max(limit - found.length, limit - MIN_SEARCH_SLOTS)
      : limit
    const items = [...given.slice(0, givenSlots), ...found].slice(0, limit)
    return items.map((item, i) => new MentionMenuOption(item, i))
  }, [query, searchText, trigger, filter, source, limit, error, searchItems])

  // nothing matches the search, the menu gets out of the way. A filter keeps the menu, it is the
  // only way to turn the filter off again, until a space shows the mention is done.
  const isHidden =
    !options.length &&
    !error &&
    !searchError &&
    !isSearching &&
    !!query &&
    (!filter || query.includes(' '))

  const onSelectOption = useCallback(
    (option: MentionMenuOption, nodeToReplace: TextNode | null, closeMenu: () => void) => {
      editor.update(() => {
        const { type, id, label, mentionLabel } = option.item
        const mentionNode = $createMentionNode(type, id, mentionLabel || label)
        if (nodeToReplace) {
          nodeToReplace.replace(mentionNode)
        } else {
          const selection = $getSelection()
          if ($isRangeSelection(selection)) selection.insertNodes([mentionNode])
        }
        // continue typing after a space, reusing an existing one
        const next = mentionNode.getNextSibling()
        if ($isTextNode(next) && next.getTextContent().startsWith(' ')) {
          next.select(1, 1)
        } else {
          const space = $createTextNode(' ')
          mentionNode.insertAfter(space)
          space.select(1, 1)
        }
        closeMenu()
      })
    },
    [editor],
  )

  // toolbar buttons type a trigger at the caret, which opens the picker
  useLayoutEffect(
    () =>
      mergeRegister(
        editor.registerCommand(
          INSERT_MENTION_TRIGGER_COMMAND,
          (payload) => {
            const { trigger: newTrigger, filter: newFilter = null } =
              typeof payload === 'string' ? { trigger: payload } : payload
            const selection = $getSelection()
            if (!$isRangeSelection(selection)) return false
            // replace an open query so buttons can switch between mention types. A hidden one is
            // text that only looked like a mention (`@nobody please review`): it stays.
            if (query !== null && !isHidden && selection.isCollapsed()) {
              const anchor = selection.anchor
              const node = anchor.getNode()
              if ($isTextNode(node)) {
                const text = node.getTextContent().slice(0, anchor.offset)
                const match = MENTION_REGEX.exec(text)
                if (match) {
                  const start = match.index + match[1].length
                  node.spliceText(start, anchor.offset - start, '', true)
                }
              }
            }
            const current = $getSelection()
            if (!$isRangeSelection(current)) return false
            const anchor = current.anchor
            const before =
              anchor.type === 'text'
                ? anchor.getNode().getTextContent().slice(0, anchor.offset)
                : ''
            const needsSpace = before.length > 0 && !/\s$/.test(before)
            current.insertText((needsSpace ? ' ' : '') + newTrigger)
            setFilter(newFilter)
            return true
          },
          COMMAND_PRIORITY_EDITOR,
        ),
      ),
    [editor, query, isHidden],
  )

  return (
    <LexicalTypeaheadMenuPlugin<MentionMenuOption>
      onQueryChange={handleQueryChange}
      onSelectOption={onSelectOption}
      triggerFn={triggerFn}
      options={options}
      parent={menuParent}
      // before the enter to submit handler of chat inputs
      commandPriority={COMMAND_PRIORITY_NORMAL}
      menuRenderFn={(
        anchorElementRef,
        { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex },
      ) => {
        const anchor = anchorElementRef.current
        // no query: the trigger is gone. Typing fast can leave Lexical's menu open (its close
        // reads a stale state), but the query is already cleared.
        if (!anchor || query === null) return null
        if (isHidden) return null

        return (
          <SuggestionMenu
            editor={editor}
            anchor={anchor}
            placement={placement}
            title={config.title}
            titleActions={
              !!config.filters?.length && (
                <Styled.MentionFilters>
                  {config.filters.map((f) => (
                    <Styled.MentionFilterButton
                      key={f.id}
                      className={clsx({ active: filter === f.id })}
                      onClick={() => setFilter((prev) => (prev === f.id ? null : f.id))}
                      data-tooltip={f.tooltip}
                      aria-label={f.tooltip}
                      data-tooltip-delay={0}
                      type="button"
                    >
                      <Icon icon={f.icon} />
                    </Styled.MentionFilterButton>
                  ))}
                </Styled.MentionFilters>
              )
            }
            options={options}
            selectedIndex={selectedIndex}
            onSelect={selectOptionAndCleanUp}
            onHighlight={setHighlightedIndex}
            // users and teams are round, entities square
            optionClassName={({ item }) =>
              item.type === 'user' || item.type === 'team' ? undefined : 'square'
            }
            emptyMessage={
              error ||
              searchError ||
              (isSearching
                ? 'Searching…'
                : search && filter && !searchText
                ? 'Type to search'
                : `No ${config.noun}s found`)
            }
            renderOption={({ item }) => (
              <>
                {source.renderOptionImage ? (
                  source.renderOptionImage(item)
                ) : item.type === 'user' ? (
                  <UserImage size={20} name={item.id} className="image" />
                ) : (
                  item.icon && (
                    <Icon icon={item.icon} className="image" style={{ color: item.color }} />
                  )
                )}
                {item.context && <span className="context">{item.context} - </span>}
                <span className="label">{item.label}</span>
                {item.suffix && <span className="suffix">{item.suffix}</span>}
                <span className="type">{upperFirst(item.type)}</span>
              </>
            )}
          />
        )
      }}
    />
  )
}

export default MentionsPlugin
