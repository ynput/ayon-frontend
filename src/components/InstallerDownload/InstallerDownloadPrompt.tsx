import { useLocalStorage } from '@shared/hooks'
import * as Styled from './InstallerDownloadPrompt.styled'
import useGetInstallerDownload from './useGetInstallerDownload'

const InstallerDownloadPrompt = () => {
  const [installersDownloaded, setInstallersDownloaded] = useLocalStorage<string[]>(
    'installers-downloaded',
    [],
  )
  const { directDownload } = useGetInstallerDownload()

  if (!directDownload || installersDownloaded?.includes(directDownload.filename)) return null
  const { url, filename } = directDownload

  const hide = () => setInstallersDownloaded([...installersDownloaded, filename])

  const handleDirectDownload = () => {
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    hide()
  }

  return (
    <Styled.Container>
      <Styled.DownloadButton icon="install_desktop" onClick={handleDirectDownload}>
        Download launcher
      </Styled.DownloadButton>
      <Styled.CloseButton icon="close" onClick={hide} />
    </Styled.Container>
  )
}

export default InstallerDownloadPrompt
