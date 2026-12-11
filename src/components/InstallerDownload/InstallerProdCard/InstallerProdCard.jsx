// shows the production installers available for download for a specific platform
import clsx from 'clsx'
import * as Styled from './InstallerProdCard.styled'
import { Button, Icon } from '@ynput/ayon-react-components'
import PlatformVariantIcon from '../PlatformVariantIcon'
import {
  getDistroCompatibilityHint,
  getManifestPlatformTag,
  getInstallerVariantLabel,
  getPlatformLabel,
  INSTALLER_CHOICE_HINTS,
} from '@helpers/platformTags'

// 312000000 -> 312 MB
const formatSize = (size) => {
  if (!size) return ''
  if (size >= 1e9) return `${(size / 1e9).toFixed(1)} GB`
  return `${Math.round(size / 1e6)} MB`
}

// recommendedFilename: the variant that matches the user's machine (if known)
const InstallerProdCard = ({
  platform,
  version,
  isFeatured = false,
  installers = [],
  recommendedFilename,
  onInstall,
}) => {
  const title = getPlatformLabel(platform) || 'Unknown'
  const showChoiceHint = isFeatured && installers.length > 1 && !recommendedFilename

  return (
    <Styled.Card className={clsx({ featured: isFeatured })}>
      <Styled.Header>
        <PlatformVariantIcon platform={platform} />
        <h2>{title}</h2>
        {version && <span className="version">Launcher {version}</span>}
      </Styled.Header>
      {showChoiceHint && <Styled.Hint>{INSTALLER_CHOICE_HINTS[platform]}</Styled.Hint>}
      <Styled.Variants>
        {installers?.length ? (
          installers.map((installer) => {
            // e.g. Rocky Linux 9 (x86_64), Apple Silicon, Windows (x86_64)
            const label = getInstallerVariantLabel(getManifestPlatformTag(installer))
            const compatibility = getDistroCompatibilityHint(installer.distro)
            const isRecommended = isFeatured && recommendedFilename === installer.filename
            return (
              <Styled.Variant
                key={installer.filename}
                className={clsx({ recommended: isRecommended })}
                onClick={() => onInstall(installer)}
                data-tooltip={`Download ${installer.filename}`}
                data-tooltip-delay={500}
              >
                <Styled.VariantIcon>
                  <PlatformVariantIcon platform={installer.platform} distro={installer.distro} />
                </Styled.VariantIcon>
                <Styled.VariantText>
                  <span className="label">
                    <span className="name">{label}</span>
                    {isRecommended && <Styled.Badge>Recommended</Styled.Badge>}
                  </span>
                  {compatibility && <span className="detail">{compatibility}</span>}
                  <span className="detail filename">
                    {[installer.filename, formatSize(installer.size)].filter(Boolean).join(' · ')}
                  </span>
                </Styled.VariantText>
                <Icon icon="download" />
              </Styled.Variant>
            )
          })
        ) : (
          <Button disabled variant="text">
            None available
          </Button>
        )}
      </Styled.Variants>
    </Styled.Card>
  )
}

export default InstallerProdCard
