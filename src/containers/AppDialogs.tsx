import { lazyComponent } from '@shared/util'
import { usePowerpack } from '@shared/context'
import { ConfirmDialog } from '@shared/components/ConfirmDialog'
import { useAppSelector } from '@state/store'

const ShareDialog = lazyComponent(() => import('@components/ShareDialog').then((m) => m.default))
const PowerpackDialog = lazyComponent(() =>
  import('@shared/components/Powerpack/PowerpackDialog').then((m) => m.PowerpackDialog),
)

/** The dialogs any page can open through the store or a context. Their code loads with the first use. */
const AppDialogs = () => {
  const isSharing = useAppSelector(({ context: { share } }) => !!share.name && !!share.data)
  const { powerpackDialog, addonDialog } = usePowerpack()

  return (
    <>
      <ConfirmDialog />
      {isSharing && <ShareDialog />}
      {(powerpackDialog || addonDialog) && <PowerpackDialog />}
    </>
  )
}

export default AppDialogs
