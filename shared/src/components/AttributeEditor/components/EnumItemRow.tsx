import { FC } from 'react'
import { Icon } from '@ynput/ayon-react-components'

import type { EnumItem } from '@shared/api'
import { getEnumIconVisual } from '@shared/util/attributeEnum'

interface EnumItemIconProps {
  icon?: EnumItem['icon']
  color?: string | null
  reserveSpace?: boolean
}

export const EnumItemIcon: FC<EnumItemIconProps> = ({ icon, color, reserveSpace }) => {
  const visual = getEnumIconVisual(icon)
  if (visual?.kind === 'image')
    return <img src={visual.src} alt="" className={visual.round ? 'round' : undefined} />
  if (visual) return <Icon icon={visual.name} style={{ color: color ?? visual.color }} />
  return reserveSpace ? <span className="icon-slot" /> : null
}
