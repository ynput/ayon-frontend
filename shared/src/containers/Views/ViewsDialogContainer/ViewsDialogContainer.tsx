import { FC, useMemo } from 'react'
import { useViewsContext } from '../context'
import { useLoadModule } from '@shared/hooks/useLoadModule'
import ViewFormDialogFallback from './ViewFormDialogFallback'
import { Dialog } from '@ynput/ayon-react-components'
import { usePowerpack } from '@shared/context'

export const VIEWS_DIALOG_CLASS = 'views-dialog' as const

interface ViewsDialogContainerProps {}

const ViewsDialogContainer: FC<ViewsDialogContainerProps> = ({}) => {
  const {
    editingView,
    editingViewData,
    isLoadingEditingViewData,
    setEditingView,
    viewType,
    viewAlias,
    projectName,
    currentUser,
    viewSettings,
    shareOptions,
    setSelectedView,
    onCreateView,
    onUpdateView,
    onDeleteView,
    api,
    dispatch,
  } = useViewsContext()

  const { powerLicense } = usePowerpack()

  const [ViewFormDialog, { isLoading: isLoadingQueries, outdated }] = useLoadModule({
    addon: 'powerpack',
    remote: 'views',
    module: 'ViewFormDialog',
    fallback: ViewFormDialogFallback,
    minVersion: '1.1.1',
    skip: !viewType || !powerLicense,
  })

  // the form starts over with a new object
  const formView = useMemo(
    () => ({
      viewId: typeof editingView === 'string' ? editingView : undefined,
      ...(editingViewData || {}),
    }),
    [editingView, editingViewData],
  )

  if (!viewType || !editingView) return null

  if (editingView && outdated) {
    return (
      <Dialog
        isOpen
        header="Powerpack Update Required"
        onClose={() => setEditingView(null)}
        size="sm"
      >
        <p>Please update the Powerpack addon to at least {outdated.required}</p>
      </Dialog>
    )
  }

  return (
    <ViewFormDialog
      editingView={formView}
      isLoading={isLoadingEditingViewData}
      viewSettings={viewSettings}
      setEditingView={setEditingView}
      viewType={viewType}
      viewAlias={viewAlias}
      projectName={projectName}
      shareOptions={shareOptions}
      setSelected={setSelectedView}
      onCreateView={onCreateView}
      onUpdateView={onUpdateView}
      onDeleteView={onDeleteView}
      api={api}
      dispatch={dispatch}
      currentUser={currentUser}
      pt={{
        dialog: {
          className: VIEWS_DIALOG_CLASS,
        },
      }}
    />
  )
}

export default ViewsDialogContainer
