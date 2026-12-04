import type { UseExtraSlices } from '../context/slicer'
import { useProjectContext } from '@shared/context'
import type { AttributeModel } from '@shared/api'
import { getEnumIconVisual } from '@shared/util/attributeEnum'

type Props = {
  scopes?: string[]
  useExtraSlices: UseExtraSlices
}

const useProjectAnatomySlices = ({ scopes, useExtraSlices }: Props) => {
  const { isLoading, productTypes, ...project } = useProjectContext()

  const { formatStatuses, formatTaskTypes, formatProductTypes, formatTypes, formatAttribute } =
    useExtraSlices()

  const getStatuses = async () => formatStatuses(project, scopes)

  const getTypes = async () => formatTypes(project)

  const getTaskTypes = async () => formatTaskTypes(project)

  const getProductTypes = async () => formatProductTypes(productTypes)

  // icons come from the enum items: the addon only keeps string icons, and can't show images
  const getAttribute = async (attribute: AttributeModel) => {
    if (!formatAttribute) return undefined // addon version is too low
    const visuals = new Map(
      (attribute.data.enum || []).map((item) => [String(item.value), getEnumIconVisual(item.icon)]),
    )
    return formatAttribute(attribute).map((row) => {
      const visual = visuals.get(row.id)
      if (visual?.kind === 'image') {
        const imgShape = visual.round ? ('circle' as const) : ('square' as const)
        return { ...row, icon: undefined, img: visual.src, imgShape }
      }
      if (visual) return { ...row, icon: visual.name, iconColor: row.iconColor ?? visual.color }
      return { ...row, icon: undefined }
    })
  }

  return { project, getStatuses, getTypes, getTaskTypes, getProductTypes, getAttribute, isLoading }
}

export default useProjectAnatomySlices
