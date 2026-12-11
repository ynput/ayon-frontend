// shows the production installers available for download for a specific platform
import clsx from 'clsx'
import * as Styled from './InstallerProdCard.styled'
import AppleLogo from '@/svg/AppleLogo'
import LinuxLogo from '@/svg/LinuxLogo'
import WindowsLogo from '@/svg/WindowsLogo'
import { Button } from '@ynput/ayon-react-components'
import { getManifestPlatformTag, getPlatformTagVariantLabel } from '@helpers/platformTags'

// recommendedFilename: the variant that matches the user's machine (if known)
const InstallerProdCard = ({
  platform,
  isFeatured = false,
  installers = [],
  recommendedFilename,
  onInstall,
}) => {
  let title, icon

  switch (platform) {
    case 'windows':
      title = 'Windows'
      icon = <WindowsLogo />
      break
    case 'darwin':
      title = 'macOS'
      icon = <AppleLogo />
      break
    case 'linux':
      title = 'Linux'
      icon = <LinuxLogo />
      break
    default:
      title = 'Unknown'
      icon = null
  }

  return (
    <Styled.Card className={clsx({ featured: isFeatured })}>
      {icon}
      <h2>{title} installer</h2>
      <Styled.DownloadLinks>
        {installers?.length ? (
          installers.map((installer) => {
            // e.g. Rocky 9 (x86_64), Apple Silicon. Empty for generic installers
            const variantLabel = getPlatformTagVariantLabel(getManifestPlatformTag(installer))
            const isHighlighted =
              isFeatured && (!recommendedFilename || recommendedFilename === installer.filename)
            return (
              <Button
                key={installer.filename}
                onClick={() => onInstall(installer)}
                variant={isHighlighted ? 'filled' : 'text'}
                icon={isHighlighted ? 'install_desktop' : null}
                data-tooltip={variantLabel ? installer.filename : undefined}
              >
                {variantLabel ? (
                  <Styled.Variant>
                    <span className="label">{variantLabel}</span>
                    <span className="filename">{installer.filename}</span>
                  </Styled.Variant>
                ) : (
                  installer.filename
                )}
              </Button>
            )
          })
        ) : (
          <Button disabled variant="text">
            None available
          </Button>
        )}
      </Styled.DownloadLinks>
    </Styled.Card>
  )
}

export default InstallerProdCard
