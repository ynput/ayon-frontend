import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import {
  LexicalTypeaheadMenuPlugin,
  MenuOption,
  type MenuTextMatch,
} from '@lexical/react/LexicalTypeaheadMenuPlugin'
import {
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_EDITOR,
  COMMAND_PRIORITY_NORMAL,
  createCommand,
  type LexicalCommand,
  type TextNode,
} from 'lexical'
import { mergeRegister } from '@lexical/utils'
import { Icon } from '@ynput/ayon-react-components'
import { $createActionNode, $isActionNode, ActionNode } from '../nodes/ActionNode'
import type { ActionRefType, EditorAction, EditorActionOption, MentionPlacement } from '../types'
import SuggestionMenu from './SuggestionMenu'
import { $isSelectionInCode } from './selectionHelpers'

// add an action to the text, replacing the one of the same type
export const INSERT_ACTION_COMMAND: LexicalCommand<{ type: ActionRefType; value: string }> =
  createCommand('INSERT_ACTION_COMMAND')

// type `/{type} ` at the caret, which opens the picker of the action
export const OPEN_ACTION_PICKER_COMMAND: LexicalCommand<ActionRefType> = createCommand(
  'OPEN_ACTION_PICKER_COMMAND',
)

class ActionMenuOption extends MenuOption {
  action: EditorAction
  option: EditorActionOption
  constructor(action: EditorAction, option: EditorActionOption) {
    super(`${action.type}:${option.value}`)
    this.action = action
    this.option = option
  }
}

// options whose label, or a word of it, starts with the search
export const filterActionOptions = (options: EditorActionOption[], search: string) => {
  const query = search.trim().toLowerCase()
  if (!query) return options
  return options.filter((option) => {
    const label = option.label.toLowerCase()
    return label.startsWith(query) || label.split(/\s+/).some((word) => word.startsWith(query))
  })
}

/**
 * Add an action to the text with its node, e.g. a status change. There is one action of each
 * type: the others of the type are removed. Followed by a space to continue typing.
 */
const $insertAction = (
  action: EditorAction,
  option: EditorActionOption,
  nodeToReplace?: TextNode | null,
) => {
  const actionNode = $createActionNode(action.type, option.value, option.label)
  if (nodeToReplace) {
    nodeToReplace.replace(actionNode)
  } else {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) return
    selection.insertNodes([actionNode])
  }

  // one action of each type: drop the others, with the space after them
  $getRoot()
    .getAllTextNodes()
    .filter(
      (node): node is ActionNode =>
        $isActionNode(node) && node !== actionNode && node.getActionType() === action.type,
    )
    .forEach((node) => {
      const next = node.getNextSibling()
      if ($isTextNode(next) && !$isActionNode(next) && next.getTextContent().startsWith(' ')) {
        next.spliceText(0, 1, '')
      }
      node.remove()
    })

  const next = actionNode.getNextSibling()
  if ($isTextNode(next) && next.getTextContent().startsWith(' ')) {
    next.select(1, 1)
  } else {
    const space = $createTextNode(' ')
    actionNode.insertAfter(space)
    space.select(1, 1)
  }
}

interface ActionsPluginProps {
  actions: EditorAction[]
  menuParent?: HTMLElement
  placement?: MentionPlacement
  readOnly?: boolean
}

/**
 * Actions run when the text is submitted, e.g. change the status (see `EditorAction`).
 * - The `/` menu opens the picker of an action by typing `/{type} ` (e.g. `/status appr`), or
 *   adds an option directly (`/approved`)
 * - Shows the icon and colour of the option on the chip of each action node
 */
const ActionsPlugin = ({
  actions,
  menuParent,
  placement = 'inline',
  readOnly,
}: ActionsPluginProps) => {
  const [editor] = useLexicalComposerContext()
  const [query, setQuery] = useState<string | null>(null)
  const typeRef = useRef<ActionRefType | null>(null)
  const [type, setType] = useState<ActionRefType | null>(null)

  const actionsRef = useRef(actions)
  actionsRef.current = actions

  const action = actions.find((a) => a.type === type)

  // `/status ` at the start of a word, followed by the search
  const regex = useMemo(
    () =>
      actions.length
        ? new RegExp(`(^|\\s)(\\/(${actions.map((a) => a.type).join('|')}) )([^\\n]{0,40})$`)
        : null,
    [actions.map((a) => a.type).join()],
  )

  const triggerFn = useCallback(
    (text: string): MenuTextMatch | null => {
      if (!regex || $isSelectionInCode()) return null
      const match = regex.exec(text)
      if (!match) return null
      typeRef.current = match[3] as ActionRefType
      return {
        leadOffset: match.index + match[1].length,
        matchingString: match[4],
        replaceableString: match[2] + match[4],
      }
    },
    [regex],
  )

  const handleQueryChange = useCallback((matchingString: string | null) => {
    setQuery(matchingString)
    setType(matchingString === null ? null : typeRef.current)
  }, [])

  const options = useMemo(() => {
    if (query === null || !action) return []
    return filterActionOptions(action.options, query).map(
      (option) => new ActionMenuOption(action, option),
    )
  }, [query, action])

  const onSelectOption = useCallback(
    (option: ActionMenuOption, nodeToReplace: TextNode | null, closeMenu: () => void) => {
      editor.update(() => {
        $insertAction(option.action, option.option, nodeToReplace)
        closeMenu()
      })
    },
    [editor],
  )

  useLayoutEffect(
    () =>
      mergeRegister(
        editor.registerCommand(
          INSERT_ACTION_COMMAND,
          ({ type, value }) => {
            const action = actionsRef.current.find((a) => a.type === type)
            const option = action?.options.find((o) => o.value === value)
            if (!action || !option) return false
            $insertAction(action, option)
            return true
          },
          COMMAND_PRIORITY_EDITOR,
        ),
        editor.registerCommand(
          OPEN_ACTION_PICKER_COMMAND,
          (type) => {
            const selection = $getSelection()
            if (!$isRangeSelection(selection)) return false
            const anchor = selection.anchor
            const before =
              anchor.type === 'text'
                ? anchor.getNode().getTextContent().slice(0, anchor.offset)
                : ''
            const needsSpace = before.length > 0 && !/\s$/.test(before)
            selection.insertText(`${needsSpace ? ' ' : ''}/${type} `)
            return true
          },
          COMMAND_PRIORITY_EDITOR,
        ),
      ),
    [editor],
  )

  // the chip shows the icon and colour of its option, which can load after the text
  useEffect(() => {
    const style = (key: string) => {
      const node = $getNodeByKey(key)
      const dom = editor.getElementByKey(key)
      if (!dom || !$isActionNode(node)) return
      const option = actions
        .find((a) => a.type === node.getActionType())
        ?.options.find((o) => o.value === node.getActionValue())
      if (option?.icon) dom.setAttribute('data-icon', option.icon)
      else dom.removeAttribute('data-icon')
      if (option?.color) dom.style.setProperty('--md-action-color', option.color)
      else dom.style.removeProperty('--md-action-color')
    }
    return editor.registerMutationListener(
      ActionNode,
      (mutations) =>
        editor.getEditorState().read(() => {
          for (const [key, mutation] of mutations) if (mutation !== 'destroyed') style(key)
        }),
      { skipInitialization: false },
    )
  }, [editor, actions])

  if (readOnly) return null

  return (
    <LexicalTypeaheadMenuPlugin<ActionMenuOption>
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
        if (!anchor || !action) return null
        // the search matches nothing, the text after the command is just text
        if (!options.length && query?.trim()) return null
        return (
          <SuggestionMenu
            editor={editor}
            anchor={anchor}
            placement={placement}
            title={action.title ?? action.label}
            options={options}
            selectedIndex={selectedIndex}
            onSelect={selectOptionAndCleanUp}
            onHighlight={setHighlightedIndex}
            optionClassName={() => 'square'}
            emptyMessage={`No ${action.noun ?? 'options'} found`}
            renderOption={({ option }) => (
              <>
                {option.icon && (
                  <Icon icon={option.icon} className="image" style={{ color: option.color }} />
                )}
                <span className="label">{option.label}</span>
                {option.suffix && <span className="suffix">{option.suffix}</span>}
              </>
            )}
          />
        )
      }}
    />
  )
}

export default ActionsPlugin
