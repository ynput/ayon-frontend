import type { FC } from 'react'
import InstallerDownloadPrompt from '@components/InstallerDownload/InstallerDownloadPrompt'
import ReleaseInstallerPrompt from '@containers/ReleaseInstallerDialog/ReleaseInstallerPrompt/ReleaseInstallerPrompt'

// download the launcher, set up the pipeline: AppHeader shows them a little after start up
const HeaderPrompts: FC<{ isAdmin: boolean }> = ({ isAdmin }) => (
  <>
    <InstallerDownloadPrompt />
    {isAdmin && <ReleaseInstallerPrompt />}
  </>
)

export default HeaderPrompts
