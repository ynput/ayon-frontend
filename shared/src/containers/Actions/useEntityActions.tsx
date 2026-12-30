import { MouseEvent, useEffect, useState } from 'react'
import { toast } from 'react-toastify'
import type { BaseActionManifest } from '@shared/api'
import type { ActionTriggersProps } from '@shared/hooks/useActionTriggers'
import { lazyComponent } from '@shared/util/lazyComponent'
import type { BundleMode } from '@shared/util/getBundleMode'
import { useAvailableActions, type ActionsTarget } from './useAvailableActions'
import { useRunAction } from './useRunAction'

// the form (and its markdown labels) loads when an action is configured
const ActionConfigDialog = lazyComponent(() =>
  import('./ActionConfigDialog').then((m) => m.ActionConfigDialog),
)

export interface EntityActionsProps extends ActionTriggersProps, ActionsTarget {
  bundleMode: BundleMode
}

/**
 * The actions available for the entities, and running or configuring one. Render `dialogs`: an
 * action's form and its configuration open in them.
 */
export const useEntityActions = ({
  entities,
  entityType,
  entitySubTypes,
  projectActionsProjectName,
  searchParams,
  bundleMode,
  onNavigate,
  onSetSearchParams,
  urlHost,
}: EntityActionsProps) => {
  const { context, actions, actionsVariant, isFetchingActions, isFetchingBundles } =
    useAvailableActions({
      entities,
      entityType,
      entitySubTypes,
      projectActionsProjectName,
      bundleMode,
    })
  const { runAction, executingAction, closeForm, formDialog } = useRunAction({
    onNavigate,
    onSetSearchParams,
    searchParams,
    urlHost,
  })
  const [actionBeingConfigured, setActionBeingConfigured] = useState<BaseActionManifest | null>(
    null,
  )

  // a form is for the entities it was opened for
  const contextKey = JSON.stringify(context)
  useEffect(() => closeForm(), [contextKey, closeForm])

  const handleExecuteAction = async (identifier: string, e?: MouseEvent<HTMLElement> | null) => {
    e?.preventDefault()
    const action = actions.find((option) => option.identifier === identifier)

    if (!action) {
      toast.error('Action not found')
      console.warn('Action not found', identifier)
      return
    }

    await runAction(action, context)
  }

  const handleConfigureAction = (identifier: string) => {
    const action = actions.find((data) => data.identifier === identifier)
    if (!action) return
    setActionBeingConfigured(action)
  }

  const dialogs = (
    <>
      {actionBeingConfigured && (
        <ActionConfigDialog
          action={actionBeingConfigured}
          // @ts-expect-error
          context={context}
          onClose={() => setActionBeingConfigured(null)}
        />
      )}
      {formDialog}
    </>
  )

  return {
    actions,
    actionsVariant,
    isFetchingActions,
    isFetchingBundles,
    executingAction,
    handleExecuteAction,
    handleConfigureAction,
    dialogs,
  }
}
