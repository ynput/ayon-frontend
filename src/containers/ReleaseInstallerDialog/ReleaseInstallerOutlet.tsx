import { useAppSelector } from '@state/store'
import { lazyComponent } from '@shared/util'

// the installer dialog's code loads when it first opens
const ReleaseInstallerDialog = lazyComponent(() =>
  import('./ReleaseInstallerDialog').then((m) => m.default),
)

const ReleaseInstallerOutlet = () =>
  useAppSelector((state) => state.releaseInstaller.open) ? <ReleaseInstallerDialog /> : null

export default ReleaseInstallerOutlet
