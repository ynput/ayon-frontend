import { FC } from 'react'

import type { EnumItem } from '@shared/api'
import { EnumCellValue } from '@shared/containers/ProjectTreeTable/widgets/EnumCellValue'

interface EnumItemChipProps {
  item: Pick<EnumItem, 'label' | 'value' | 'icon' | 'color'>
}

/** an enum item as it shows in the table and the details panel */
export const EnumItemChip: FC<EnumItemChipProps> = ({ item }) => (
  <EnumCellValue
    selectedOptions={[item]}
    pill="tinted"
    isReadOnly
    style={{ width: 'auto', minWidth: 0 }}
  />
)
