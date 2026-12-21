import { useState } from 'react'
import { toast } from 'react-toastify'
import type { MentionSearchType } from '@shared/api'
import {
  EntityPickerDialog,
  type PickerEntityType,
} from '@shared/containers/EntityPickerDialog/EntityPickerDialog'
import { getRequestErrorString } from '@shared/util'
import type { MentionBrowseProps } from '../types'
import type { ProjectMentionLookup } from './useProjectMentionSearch'

export interface MentionEntityPickerProps extends MentionBrowseProps {
  projectName: string
  lookup: ProjectMentionLookup
}

/**
 * The project's entity picker with its search, opened with the typed text. One type opens that
 * type's picker; several browse the project and pick any of them. The picked entities become
 * mentions with the folder in the label.
 */
export const MentionEntityPicker = ({
  projectName,
  types,
  query,
  onPick,
  onClose,
  lookup,
}: MentionEntityPickerProps) => {
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (ids: string[], _entities: unknown, type?: PickerEntityType) => {
    if (!ids.length || !type) return onClose()
    setIsLoading(true)
    try {
      // in the order they were picked
      onPick(await lookup(type as MentionSearchType, ids))
    } catch (error) {
      toast.error(getRequestErrorString(error) || 'Could not mention the picked entities')
      onClose()
    }
  }

  return (
    <EntityPickerDialog
      projectName={projectName}
      entityType={types.length === 1 ? (types[0] as MentionSearchType) : undefined}
      entityTypes={types as MentionSearchType[]}
      initialQuery={query}
      isMultiSelect
      isLoading={isLoading}
      onSubmit={handleSubmit}
      onClose={onClose}
    />
  )
}
