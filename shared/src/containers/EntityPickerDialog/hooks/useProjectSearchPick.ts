import { useContributions, type ProjectSearchPickEntityType } from '@ynput/ayon-addon'
import { usePowerpack } from '@shared/context'
import type { PickerEntityType } from '../EntityPickerDialog'

const SEARCH_TYPES: readonly PickerEntityType[] = ['folder', 'task', 'product', 'version']

// The addon search for the picker's types (projectSearch.pick slot)
export const useProjectSearchPick = (pickTypes: PickerEntityType[]) => {
  const { contributions } = useContributions('projectSearch.pick')
  const { powerLicense, isLoading } = usePowerpack()
  const entityTypes = pickTypes.filter((type) =>
    SEARCH_TYPES.includes(type),
  ) as ProjectSearchPickEntityType[]
  const contribution = entityTypes.length
    ? contributions.find((item) => !item.powerFeature || (powerLicense && !isLoading))
    : undefined

  return { contribution, entityTypes }
}
