import React from 'react'
import { useNavigate } from 'react-router-dom'
import { useAfterStartup, useLocalStorage } from '@shared/hooks'
import * as Styled from './InstallerDownloadPrompt.styled'
import useGetInstallerDownload from './useGetInstallerDownload'

const InstallerDownloadPrompt = () => {
  const [installersDownloaded, setInstallersDownloaded] = useLocalStorage(
    'installers-downloaded',
    [],
  )

  // a prompt, not worth slowing down the page load for
  const isAfterStartup = useAfterStartup()
  const { directDownload, hasInstallerChoice, installerVersion, prodInstallers, platform } =
    useGetInstallerDownload({
      skip: !isAfterStartup,
    })
  const navigate = useNavigate()

  // more launcher variants for the user's platform (e.g. Linux distributions or macOS
  // Intel / Apple Silicon), the user picks one on the downloads page
  const choiceKey = hasInstallerChoice ? `downloads-page-${installerVersion}` : null

  const downloadFromUrl = (url, filename) => {
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.parentNode.removeChild(link)
    // set localStorage
    setInstallersDownloaded([...installersDownloaded, filename])
  }

  const handleDirectDownload = () => {
    downloadFromUrl(directDownload?.url, directDownload?.filename)
  }

  if (choiceKey) {
    // dismissed, or one of the variants was downloaded already
    if (installersDownloaded?.includes(choiceKey)) return null
    const platformInstallers = prodInstallers[platform] || []
    if (platformInstallers.some((i) => installersDownloaded?.includes(i.filename))) return null

    return (
      <Styled.Container>
        <Styled.DownloadButton
          icon={'install_desktop'}
          onClick={() => navigate('/account/downloads')}
        >
          Download launcher
        </Styled.DownloadButton>
        <Styled.CloseButton
          icon="close"
          onClick={() => setInstallersDownloaded([...installersDownloaded, choiceKey])}
        />
      </Styled.Container>
    )
  }

  if (!directDownload) return null
  if (installersDownloaded?.includes(directDownload?.filename)) return null

  return (
    <Styled.Container>
      {directDownload && (
        <Styled.DownloadButton icon={'install_desktop'} onClick={handleDirectDownload}>
          Download launcher
        </Styled.DownloadButton>
      )}

      <Styled.CloseButton
        icon="close"
        onClick={() => setInstallersDownloaded([...installersDownloaded, directDownload.filename])}
      />
    </Styled.Container>
  )
}

export default InstallerDownloadPrompt
