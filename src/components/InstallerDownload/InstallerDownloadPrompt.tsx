import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '@ynput/ayon-react-components'
import type { Installer } from '@shared/api'
import { useLocalStorage } from '@shared/hooks'
import { getPlatformLabel, INSTALLER_CHOICE_HINTS } from '@helpers/platformTags'
import * as Styled from './InstallerDownloadPrompt.styled'
import InstallerVariantList from './InstallerVariantList'
import useGetInstallerDownload from './useGetInstallerDownload'

const InstallerDownloadPrompt = () => {
  const [installersDownloaded, setInstallersDownloaded] = useLocalStorage<string[]>(
    'installers-downloaded',
    [],
  )
  const { directDownload, hasInstallerChoice, installerVersion, prodInstallers, platform } =
    useGetInstallerDownload()
  const navigate = useNavigate()

  // list of variants to choose from (when the user's machine can't be matched to one)
  const [isChoiceOpen, setIsChoiceOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isChoiceOpen) return
    const handleClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsChoiceOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsChoiceOpen(false)
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isChoiceOpen])

  // hides the prompt: the installer was downloaded, or the prompt was dismissed
  const hide = (key: string) => setInstallersDownloaded([...installersDownloaded, key])

  const downloadFromUrl = (url: string, filename: string) => {
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    hide(filename)
  }

  // same sources as on the downloads page: prefer the server, then http
  const handleVariantDownload = (installer: Installer) => {
    const sources = installer.sources || []
    const url = sources.some((source) => source.type === 'server')
      ? `/api/desktop/installers/${installer.filename}`
      : sources.find((source) => source.type === 'http')?.url
    setIsChoiceOpen(false)
    if (url) downloadFromUrl(url, installer.filename)
    else navigate('/account/downloads')
  }

  // more launcher variants for the user's platform (e.g. Linux distributions or macOS
  // Intel / Apple Silicon), the user picks one of them
  if (hasInstallerChoice) {
    const choiceKey = `downloads-page-${installerVersion}`
    // dismissed, or one of the variants was downloaded already
    if (installersDownloaded?.includes(choiceKey)) return null
    const platformInstallers = prodInstallers[platform] || []
    if (platformInstallers.some((i) => installersDownloaded?.includes(i.filename))) return null

    return (
      <Styled.Container ref={containerRef}>
        <Styled.DownloadButton
          icon="install_desktop"
          onClick={() => setIsChoiceOpen(!isChoiceOpen)}
          className={isChoiceOpen ? 'active' : undefined}
        >
          Download launcher
          <Icon icon={isChoiceOpen ? 'expand_less' : 'expand_more'} className="chevron" />
        </Styled.DownloadButton>
        <Styled.CloseButton icon="close" onClick={() => hide(choiceKey)} />
        {isChoiceOpen && (
          <Styled.Choice>
            <Styled.ChoiceTitle>
              {getPlatformLabel(platform)} launcher {installerVersion}
              {INSTALLER_CHOICE_HINTS[platform] && (
                <span className="hint">{INSTALLER_CHOICE_HINTS[platform]}</span>
              )}
            </Styled.ChoiceTitle>
            <InstallerVariantList
              installers={platformInstallers}
              onSelect={handleVariantDownload}
            />
            <Styled.ChoiceFooter
              onClick={() => {
                setIsChoiceOpen(false)
                navigate('/account/downloads')
              }}
            >
              All launchers
              <Icon icon="arrow_forward" />
            </Styled.ChoiceFooter>
          </Styled.Choice>
        )}
      </Styled.Container>
    )
  }

  if (!directDownload || installersDownloaded?.includes(directDownload.filename)) return null
  const { url, filename } = directDownload

  return (
    <Styled.Container>
      <Styled.DownloadButton icon="install_desktop" onClick={() => downloadFromUrl(url, filename)}>
        Download launcher
      </Styled.DownloadButton>
      <Styled.CloseButton icon="close" onClick={() => hide(filename)} />
    </Styled.Container>
  )
}

export default InstallerDownloadPrompt
