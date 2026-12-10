import { useContributions, type ProjectSearchPickEntityType } from '@ynput/ayon-addon'
import { usePowerpack } from '@shared/context'
import type { PickerEntityType } from '../EntityPickerDialog'

const SEARCH_TYPES: readonly PickerEntityType[] = ['folder', 'task', 'product', 'version']

// The addon search for the picker's type (projectSearch.pick slot)
export const useProjectSearchPick = (entityType: PickerEntityType) => {
  const { contributions } = useContributions('projectSearch.pick')
  const { powerLicense, isLoading } = usePowerpack()
  const searchable = SEARCH_TYPES.includes(entityType)
  const contribution = searchable
    ? contributions.find((item) => !item.powerFeature || (powerLicense && !isLoading))
    : undefined

  return { contribution, entityTypes: [entityType as ProjectSearchPickEntityType] }
}
