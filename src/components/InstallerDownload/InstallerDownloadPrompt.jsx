import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAfterStartup, useLocalStorage } from '@shared/hooks'
import { Icon } from '@ynput/ayon-react-components'
import * as Styled from './InstallerDownloadPrompt.styled'
import * as CardStyled from './InstallerProdCard/InstallerProdCard.styled'
import useGetInstallerDownload from './useGetInstallerDownload'
import PlatformVariantIcon from './PlatformVariantIcon'
import {
  getDistroCompatibilityHint,
  getInstallerVariantLabel,
  getManifestPlatformTag,
  getPlatformLabel,
  INSTALLER_CHOICE_HINTS,
} from '@helpers/platformTags'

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

  // list of variants to choose from (when the user's machine can't be matched to one)
  const [isChoiceOpen, setIsChoiceOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!isChoiceOpen) return
    const handleClick = (e) => {
      if (!containerRef.current?.contains(e.target)) setIsChoiceOpen(false)
    }
    const handleKey = (e) => e.key === 'Escape' && setIsChoiceOpen(false)
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isChoiceOpen])

  // more launcher variants for the user's platform (e.g. Linux distributions or macOS
  // Intel / Apple Silicon), the user picks one of them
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

  // same sources as on the downloads page: prefer the server, then http
  const handleVariantDownload = (installer) => {
    const sources = installer.sources || []
    const url = sources.some((source) => source.type === 'server')
      ? `/api/desktop/installers/${installer.filename}`
      : sources.find((source) => source.type === 'http')?.url
    setIsChoiceOpen(false)
    if (url) downloadFromUrl(url, installer.filename)
    else navigate('/account/downloads')
  }

  if (choiceKey) {
    // dismissed, or one of the variants was downloaded already
    if (installersDownloaded?.includes(choiceKey)) return null
    const platformInstallers = prodInstallers[platform] || []
    if (platformInstallers.some((i) => installersDownloaded?.includes(i.filename))) return null
    const platformLabel = getPlatformLabel(platform)

    return (
      <Styled.Container ref={containerRef}>
        <Styled.DownloadButton
          icon={'install_desktop'}
          onClick={() => setIsChoiceOpen(!isChoiceOpen)}
          className={isChoiceOpen ? 'active' : undefined}
        >
          Download launcher
          <Icon icon={isChoiceOpen ? 'expand_less' : 'expand_more'} className="chevron" />
        </Styled.DownloadButton>
        <Styled.CloseButton
          icon="close"
          onClick={() => setInstallersDownloaded([...installersDownloaded, choiceKey])}
        />
        {isChoiceOpen && (
          <Styled.Choice>
            <Styled.ChoiceTitle>
              {platformLabel} launcher {installerVersion}
              {INSTALLER_CHOICE_HINTS[platform] && (
                <span className="hint">{INSTALLER_CHOICE_HINTS[platform]}</span>
              )}
            </Styled.ChoiceTitle>
            {platformInstallers.map((installer) => {
              const label = getInstallerVariantLabel(getManifestPlatformTag(installer))
              const compatibility = getDistroCompatibilityHint(installer.distro)
              return (
                <CardStyled.Variant
                  key={installer.filename}
                  onClick={() => handleVariantDownload(installer)}
                  data-tooltip={`Download ${installer.filename}`}
                  data-tooltip-delay={500}
                >
                  <CardStyled.VariantIcon>
                    <PlatformVariantIcon platform={installer.platform} distro={installer.distro} />
                  </CardStyled.VariantIcon>
                  <CardStyled.VariantText>
                    <span className="label">{label}</span>
                    {compatibility && <span className="detail">{compatibility}</span>}
                  </CardStyled.VariantText>
                  <Icon icon="download" />
                </CardStyled.Variant>
              )
            })}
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
