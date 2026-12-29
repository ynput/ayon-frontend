import { MouseEvent, useEffect, useMemo, useState } from 'react'
import { toast } from 'react-toastify'
import {
  ActionContext,
  useExecuteActionMutation,
  useGetActionsFromContextQuery,
  useListBundlesQuery,
} from '@shared/api'
import type { ActionTriggersProps } from '@shared/hooks/useActionTriggers'
import { useActionTriggers } from '@shared/hooks/useActionTriggers'
import type { InteractiveForm } from './InteractiveActionDialog'
import { lazyComponent } from '@shared/util/lazyComponent'
import { getCurrentPlatform, getRequestErrorString } from '@shared/util'
import type { BundleMode } from '@shared/util/getBundleMode'
import { useGlobalContext } from '@shared/context'

// the forms (and their markdown labels) load when an action asks for one
const ActionConfigDialog = lazyComponent(() =>
  import('./ActionConfigDialog').then((m) => m.ActionConfigDialog),
)
const InteractiveActionDialog = lazyComponent(() =>
  import('./InteractiveActionDialog').then((m) => m.InteractiveActionDialog),
)

export interface EntityActionsProps extends ActionTriggersProps {
  entities: { id: string; projectName: string; entitySubType?: string }[]
  entityType: ActionContext['entityType']
  entitySubTypes?: string[]
  projectActionsProjectName?: string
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
}: EntityActionsProps) => {
  const { user } = useGlobalContext()
  // special triggers the actions can make to perform stuff on the client
  const { handleActionPayload } = useActionTriggers({ onNavigate, onSetSearchParams, searchParams })
  const [actionBeingConfigured, setActionBeingConfigured] = useState<any>(null)
  const [interactiveForm, setInteractiveForm] = useState<any>(null)

  const context: ActionContext | null = useMemo(() => {
    // lets addons tailor actions to the client platform
    const currentPlatform = getCurrentPlatform()
    const platform = currentPlatform === 'other' ? undefined : currentPlatform

    if (projectActionsProjectName) {
      return {
        entityType: 'project',
        projectName: projectActionsProjectName,
        clientType: 'web',
        platform,
      }
    }
    if (!entities.length) return null
    if (!entities[0].projectName) return null

    // get a list of unique entity subtypes from loaded data
    const entitySubtypesLoaded = entities
      .filter((entity) => entity.entitySubType)
      .map((entity) => entity.entitySubType as string)
      .filter((value, index, self) => self.indexOf(value) === index && value)

    // try and use the passed in entitySubTypes, if not use the loaded ones
    const entitySubTypesToUse = entitySubTypes?.length ? entitySubTypes : entitySubtypesLoaded

    // all types except version/representation/workfile should have subtypes
    if (
      !entitySubTypesToUse?.length &&
      entityType !== 'version' &&
      entityType !== 'representation' &&
      entityType !== 'workfile'
    ) {
      console.warn('No entity subtypes found')
      return null
    }

    return {
      projectName: entities[0].projectName,
      entityType: entityType,
      entityIds: entities.map((entity) => entity.id),
      entitySubtypes: entitySubTypesToUse,
      clientType: 'web',
      platform,
    }
  }, [entities, entityType, entitySubTypes, projectActionsProjectName])

  useEffect(() => {
    setInteractiveForm(null)
  }, [JSON.stringify(context)])

  // we must get the developers current dev bundle name
  const { data: bundlesData, isFetching: isFetchingBundles } = useListBundlesQuery(
    { archived: false },
    { skip: bundleMode !== 'developer' },
  )
  const bundles = bundlesData?.bundles || []
  // find isDev bundles and then match current username to activeUser, if not found then use the first isDev bundle
  const myDevBundleName = useMemo(() => {
    if (!bundles?.length) return null
    if (bundleMode !== 'developer') return null
    const devBundles = bundles.filter((bundle) => bundle.isDev)
    if (!devBundles.length) return null
    const myDevBundle = devBundles.find((bundle) => bundle.activeUser === user?.name)
    return myDevBundle?.name || devBundles[0].name
  }, [bundles, bundleMode, user?.name])
  const actionsVariant = useMemo(() => {
    if (bundleMode === 'developer') {
      return myDevBundleName || 'developer'
    }
    return bundleMode
  }, [bundleMode, myDevBundleName])

  const { data, isFetching: isFetchingActions } = useGetActionsFromContextQuery(
    {
      mode: 'simple',
      variant: actionsVariant,
      actionContext: context as ActionContext,
    },
    { skip: !context },
  )

  const actions = data?.actions || []

  const [executeAction, { isLoading: isLoadingExecution, originalArgs }] =
    useExecuteActionMutation()
  const executingAction = isLoadingExecution && originalArgs?.identifier

  const handleExecuteAction = async (
    identifier: string,
    e?: MouseEvent<HTMLElement> | null,
    formData?: InteractiveForm,
  ) => {
    e?.preventDefault()
    const action = actions.find((option) => option.identifier === identifier)

    if (!action) {
      toast.error('Action not found')
      console.warn('Action not found', identifier)
      return
    }

    const params = {
      addonName: action.addonName as string,
      addonVersion: action.addonVersion as string,
      variant: action.variant,
      identifier: action.identifier,
    }

    const actionContext = { ...context }
    if (formData) {
      actionContext.formData = formData
    }

    let response = null

    try {
      response = await executeAction({ actionContext, ...params }).unwrap()
    } catch (error: any) {
      toast.error(getRequestErrorString(error) || 'Error executing action')
      return
    }

    try {
      // Toast the message if it is available
      if (response?.message) {
        if (response?.success) {
          toast.success(response.message, { autoClose: 2000 })
        } else {
          toast.error(response.message, { autoClose: 2000 })
        }
      }

      // Even if response?.success is false, we still want to handle the payload
      // as it may contain useful information - complex error messages in form,
      // redirect to another page etc. If the action just needs to abort,
      // it raises exception instead of returning a response with success: false

      // Use the new hook to handle payload
      if (response?.payload) {
        if (response.type === 'form') {
          // action requests additional information from the user.
          // we show a dialog with the form and when the user submits it we call the action again

          // It probably does not make sense to move to the useActionTriggers hook
          // as it need contexts and the dialog
          const intf = {
            identifier,
            // @ts-expect-error
            title: response.payload['title'],
            // @ts-expect-error
            fields: response.payload['fields'],
            // @ts-expect-error
            submitLabel: response.payload['submit_label'],
            // @ts-expect-error
            cancelLabel: response.payload['cancel_label'],
            // @ts-expect-error
            submitIcon: response.payload['submit_icon'],
            // @ts-expect-error
            cancelIcon: response.payload['cancel_icon'],
          }
          setInteractiveForm(intf)
        } else {
          handleActionPayload(response.type as string, response.payload)
        }
      }
    } catch (error) {
      // got response, but failed to process it
      console.warn('Error during action response processing', error)
      toast.error('Error occured during action processing')
    }
  }

  const handleConfigureAction = (identifier: string) => {
    const action = actions.find((data) => data.identifier === identifier)
    if (!action) return
    setActionBeingConfigured(action)
  }

  const handleSubmitInteractiveForm = async (identifier: string, formData: InteractiveForm) => {
    handleExecuteAction(identifier, null, formData)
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
      {interactiveForm && (
        <InteractiveActionDialog
          interactiveForm={interactiveForm}
          onClose={() => setInteractiveForm(null)}
          // @ts-expect-error
          onSubmit={handleSubmitInteractiveForm}
        />
      )}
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
