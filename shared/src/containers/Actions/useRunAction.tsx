import { useCallback, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { ActionContext, useExecuteActionMutation, type BaseActionManifest } from '@shared/api'
import type { ActionTriggersProps } from '@shared/hooks/useActionTriggers'
import { useActionTriggers } from '@shared/hooks/useActionTriggers'
import { lazyComponent } from '@shared/util/lazyComponent'
import { getRequestErrorString } from '@shared/util'

// the form (and its markdown labels) loads when an action asks for one
const InteractiveActionDialog = lazyComponent(() =>
  import('./InteractiveActionDialog').then((m) => m.InteractiveActionDialog),
)

/** Runs an action and does what it answers with. Render `formDialog`: an action's form opens in it. */
export const useRunAction = (triggers: ActionTriggersProps) => {
  // special triggers the actions can make to perform stuff on the client
  const { handleActionPayload } = useActionTriggers(triggers)
  // the form an action asked for, and what to run again with its values
  const formId = useRef(0)
  const [pendingForm, setPendingForm] = useState<{
    id: number
    form: any
    action: BaseActionManifest
    context: ActionContext | null
  } | null>(null)

  const [executeAction, { isLoading: isLoadingExecution, originalArgs }] =
    useExecuteActionMutation()
  const executingAction = isLoadingExecution && originalArgs?.identifier

  const runAction = async (
    action: BaseActionManifest,
    context: ActionContext | null,
    formData?: Record<string, any>,
  ) => {
    const { identifier } = action
    const params = {
      addonName: action.addonName as string,
      addonVersion: action.addonVersion as string,
      variant: action.variant ?? undefined,
      identifier,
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
          const payload = response.payload as Record<string, any>
          const form = {
            identifier,
            title: payload['title'],
            fields: payload['fields'],
            submitLabel: payload['submit_label'],
            cancelLabel: payload['cancel_label'],
            submitIcon: payload['submit_icon'],
            cancelIcon: payload['cancel_icon'],
          }
          setPendingForm({ id: ++formId.current, form, action, context })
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

  const closeForm = useCallback(() => setPendingForm(null), [])

  const formDialog = pendingForm && (
    <InteractiveActionDialog
      // a form that takes the place of another one doesn't keep the values typed into that
      key={pendingForm.id}
      interactiveForm={pendingForm.form}
      onClose={closeForm}
      onSubmit={(_identifier, formData) => {
        runAction(pendingForm.action, pendingForm.context, formData)
      }}
    />
  )

  return { runAction, executingAction, closeForm, formDialog }
}
