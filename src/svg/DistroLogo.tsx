// logo of a Linux distribution, nothing when there is no logo for it (see DistroLogoHelpers)
import { getDistroLogoPath } from './DistroLogoHelpers'

type DistroLogoProps = {
  distro: string
}

const DistroLogo = ({ distro }: DistroLogoProps) => {
  const path = getDistroLogoPath(distro)
  if (!path) return null
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d={path} />
    </svg>
  )
}

export default DistroLogo
