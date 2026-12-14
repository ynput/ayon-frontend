// installer variants to pick from (e.g. Linux distributions, macOS Apple Silicon / Intel)
import { Icon } from '@ynput/ayon-react-components'
import * as CardStyled from './InstallerProdCard/InstallerProdCard.styled'
import PlatformVariantIcon from './PlatformVariantIcon'
import {
  getDistroCompatibilityHint,
  getInstallerVariantLabel,
  getManifestPlatformTag,
} from '@helpers/platformTags'

const InstallerVariantList = ({ installers = [], onSelect }) =>
  installers.map((installer) => {
    const label = getInstallerVariantLabel(getManifestPlatformTag(installer))
    const compatibility = getDistroCompatibilityHint(installer.distroShort)
    return (
      <CardStyled.Variant
        key={installer.filename}
        onClick={() => onSelect(installer)}
        data-tooltip={`Download ${installer.filename}`}
        data-tooltip-delay={500}
      >
        <CardStyled.VariantIcon>
          <PlatformVariantIcon platform={installer.platform} distro={installer.distroShort} />
        </CardStyled.VariantIcon>
        <CardStyled.VariantText>
          <span className="label">{label}</span>
          {compatibility && <span className="detail">{compatibility}</span>}
        </CardStyled.VariantText>
        <Icon icon="download" />
      </CardStyled.Variant>
    )
  })

export default InstallerVariantList
