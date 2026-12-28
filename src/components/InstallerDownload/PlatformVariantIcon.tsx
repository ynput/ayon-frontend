// logo of an installer platform variant: the distribution logo for Linux builds
// of a known distribution, otherwise the platform logo
import AppleLogo from '@/svg/AppleLogo'
import DistroLogo from '@/svg/DistroLogo'
import { hasDistroLogo } from '@/svg/DistroLogoHelpers'
import LinuxLogo from '@/svg/LinuxLogo'
import WindowsLogo from '@/svg/WindowsLogo'

type PlatformVariantIconProps = {
  platform: string
  distro?: string | null
}

const PlatformVariantIcon = ({ platform, distro }: PlatformVariantIconProps) => {
  switch (platform) {
    case 'windows':
      return <WindowsLogo />
    case 'darwin':
      return <AppleLogo />
    case 'linux':
      return distro && hasDistroLogo(distro) ? <DistroLogo distro={distro} /> : <LinuxLogo />
    default:
      return null
  }
}

export default PlatformVariantIcon
