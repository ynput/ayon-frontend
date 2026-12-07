import type { EnumItem } from '@shared/api/generated/attributes'
import { getEnumIconVisual, getEnumOptionVisual } from '@shared/util/attributeEnum'

export type EnumDropdownOption = {
  label: string
  value: any
  icon?: string
  color?: string
  img?: { src: string; shape: 'square' | 'circle' }
}

// `icon` also holds the image url, for the library's value template
export const toEnumDropdownOption = (item: EnumItem): EnumDropdownOption => {
  const visual = getEnumIconVisual(item.icon)
  const { icon, img, color } = getEnumOptionVisual(item)
  return {
    label: item.label,
    value: item.value,
    icon: icon ?? img,
    color,
    img: visual?.kind === 'image' ? visual : undefined,
  }
}
