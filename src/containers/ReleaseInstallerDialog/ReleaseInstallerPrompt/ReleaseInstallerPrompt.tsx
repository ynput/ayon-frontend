import { useSessionStorage } from '@shared/hooks'
import * as Styled from './ReleaseInstallerPrompt.styled'
import { useNavigate } from 'react-router-dom'
import { useAppDispatch } from '@state/store'
import { toggleReleaseInstaller } from '@state/releaseInstaller'
import { useListInstallersQuery } from '@queries/installers/getInstallers'
import { useListDependencyPackagesQuery } from '@queries/dependencyPackages/getDependencyPackages'

const ReleaseInstallerPrompt = () => {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()

  const [showPrompt, setShowPrompt] = useSessionStorage<boolean>('releaseInstallPrompt', true)

  // get installers and dep packages and show if there are no installers or no dep packages
  const { data: { installers } = {}, isSuccess: isInstallersSuccess } = useListInstallersQuery(
    {},
    { skip: !showPrompt },
  )
  const { data: { packages } = {}, isSuccess: isPackagesSuccess } = useListDependencyPackagesQuery(
    undefined,
    { skip: !showPrompt },
  )

  const hasInstallersAndPackages =
    installers && !!installers?.length && packages && !!packages?.length

  if (!showPrompt || hasInstallersAndPackages || !isInstallersSuccess || !isPackagesSuccess)
    return null

  const handleOpen = () => {
    // go to bundles page
    navigate('/settings/bundles')
    // open menu
    dispatch(toggleReleaseInstaller({ open: true }))
  }

  return (
    <Styled.Container>
      <Styled.DownloadButton icon={'valve'} onClick={handleOpen}>
        Setup pipeline
      </Styled.DownloadButton>

      <Styled.CloseButton icon="close" onClick={() => setShowPrompt(false)} />
    </Styled.Container>
  )
}

export default ReleaseInstallerPrompt
