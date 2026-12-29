import * as Styled from './Actions.styled'
import clsx from 'clsx'
import { useMemo } from 'react'
import { ActionsDropdown, ActionsDropdownProps } from './ActionsDropdown'
import ActionIcon from './ActionIcon'
import { useEntityActions, type EntityActionsProps } from './useEntityActions'

const placeholder = {
  identifier: 'placeholder',
  label: 'Featured action slot',
  isPlaceholder: true,
  icon: { type: 'material-symbols', name: 'sync' },
  groupLabel: '',
}

interface ActionsProps extends EntityActionsProps {
  isLoadingEntity: boolean
  featuredCount?: number
  align?: ActionsDropdownProps['align']
  pt?: {
    dropdown?: Partial<ActionsDropdownProps>
  }
}

export const Actions = ({
  entities,
  entityType,
  entitySubTypes,
  isLoadingEntity,
  projectActionsProjectName,
  searchParams,
  featuredCount = 2,
  bundleMode,
  onNavigate,
  onSetSearchParams,
  align,
  pt,
}: ActionsProps) => {
  const {
    actions,
    actionsVariant,
    isFetchingActions,
    isFetchingBundles,
    executingAction,
    handleExecuteAction,
    handleConfigureAction,
    dialogs,
  } = useEntityActions({
    entities,
    entityType,
    entitySubTypes,
    projectActionsProjectName,
    searchParams,
    bundleMode,
    onNavigate,
    onSetSearchParams,
  })

  const categoryOrder = ['application', 'admin', 'workflow']
  // group actions by category
  // sort by hardcoded category, this will changing the future
  const groupedActions = useMemo(() => {
    // Step 1: Group actions by category
    const grouped = actions.reduce((acc: { [key: string]: any[] }, action) => {
      const category = action.category || 'uncategorized'
      if (!acc[category]) {
        acc[category] = []
      }
      acc[category].push(action)
      return acc
    }, {})

    // Step 5: Return the ordered groups
    return grouped
  }, [actions])

  // get categories that don't have a specific order (not in categoryOrder)
  // then sort them alphabetically
  const unorderedCategories = useMemo(
    () => [
      ...new Set(
        Object.keys(groupedActions)
          .filter((category) => !categoryOrder.includes(category))
          .sort((a, b) => a.localeCompare(b)),
      ),
    ],
    [groupedActions],
  )

  const categories = [...categoryOrder, ...unorderedCategories]

  // create the options for the dropdown, each category is separated by a divider and a title
  // for the divider we will use a custom dropdown item template
  const dropdownOptions = useMemo(() => {
    const options = []

    categories.forEach((category) => {
      if (!groupedActions[category] || !groupedActions[category].length) return

      options.push({
        label: category,
        header: true,
        value: category,
        disabled: true,
      })

      const groupOptions = groupedActions[category].map((action) => ({
        value: action.identifier,
        label: action.groupLabel ? action.groupLabel + ' ' + action.label : action.label,
        icon: action.icon,
        hasConfig: !!action.configFields,
        description: action.description,
      }))

      options.push(...groupOptions)
    })

    // if no actions, add placeholder
    if (!options.length) {
      options.push({
        label: 'No actions available',
        value: 'no-actions',
        disabled: true,
        header: true,
      })
    }

    return options
  }, [groupedActions, unorderedCategories, categoryOrder])

  const featuredActions = useMemo(() => {
    // Filter and sort to get initial featured actions
    let tempFeaturedActions = actions
      .filter((action) => action.featured)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .slice(0, featuredCount)

    // Check if we need to add more actions to reach featuredCount
    if (tempFeaturedActions.length < featuredCount) {
      categories.forEach((category) => {
        if (tempFeaturedActions.length >= featuredCount) return
        const actions = groupedActions[category]
        if (!actions || !actions.length) return

        for (let i = tempFeaturedActions.length; i < featuredCount; i++) {
          const action = actions[i]
          if (!action) break
          if (!action.icon) continue
          tempFeaturedActions.push(action)
        }
      })
    }

    return tempFeaturedActions
  }, [actions, groupedActions, placeholder])

  const loadingActions = useMemo(
    () => Array(featuredCount).fill(placeholder),
    [featuredCount, placeholder],
  )

  const isLoading = isFetchingActions || isLoadingEntity
  const featuredActionsToDisplay = isLoading ? loadingActions : featuredActions

  return (
    <Styled.Actions className={clsx('actions', { loading: isLoading })}>
      {featuredActionsToDisplay.map((action, i) => (
        <Styled.FeaturedAction
          key={action.identifier + '-' + i}
          className={clsx('action', {
            isPlaceholder: action.isPlaceholder,
          })}
          data-tooltip={action.groupLabel ? action.groupLabel + ' ' + action.label : action.label}
          disabled={action.isPlaceholder}
          onClick={(e) => handleExecuteAction(action.identifier, e)}
        >
          {/* @ts-ignore */}
          <ActionIcon icon={action.icon} isExecuting={executingAction === action.identifier} />
        </Styled.FeaturedAction>
      ))}
      <ActionsDropdown
        options={dropdownOptions}
        isLoading={(isLoading && featuredCount > 0) || isFetchingBundles}
        onAction={handleExecuteAction}
        onConfig={handleConfigureAction}
        bundleMode={bundleMode}
        actionsVariant={actionsVariant}
        align={align}
        {...pt?.dropdown}
      />
      {dialogs}
    </Styled.Actions>
  )
}
