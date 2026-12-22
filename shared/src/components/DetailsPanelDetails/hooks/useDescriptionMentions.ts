import { useMemo } from 'react'
import { useGetEntityMentionsQuery } from '@shared/api'
import type { SuggestRequest } from '@shared/api'
import {
  createFeedMentionSource,
  useProjectMentions,
  type MentionSource,
} from '@shared/components/MarkdownEditor'
import type { ProjectContextValue } from '@shared/context'
import type { TaskType } from '@shared/containers/ProjectTreeTable/types/project'
import type { FolderType } from '@shared/api'

export interface DescriptionMentionsContext {
  projectName: string
  entityType: string
  entityId: string
  productTypes?: ProjectContextValue['productTypes']
  taskTypes?: TaskType[]
  folderTypes?: FolderType[]
}

/**
 * Users, teams, sibling tasks and versions to mention in a description, the same suggestions as
 * the comments of the entity, plus the project search with Power Pack. Only fetched while editing.
 */
export const useDescriptionMentions = (
  context: DescriptionMentionsContext | undefined,
  { skip }: { skip?: boolean } = {},
): MentionSource | undefined => {
  const { data: suggestions } = useGetEntityMentionsQuery(
    {
      suggestRequest: {
        entityType: context?.entityType as SuggestRequest['entityType'],
        entityId: context?.entityId || '',
      },
      projectName: context?.projectName || '',
    },
    { skip: skip || !context?.projectName || !context?.entityId },
  )

  const { productTypes, taskTypes, folderTypes } = context ?? {}
  const projectOptions = {
    projectName: skip ? undefined : context?.projectName,
    productTypes,
    taskTypes,
    folderTypes,
  }
  const { search, lookup, power } = useProjectMentions(projectOptions)
  // keep the source stable, a new one resets the highlighted option of the picker
  return useMemo(
    () =>
      context
        ? createFeedMentionSource({
            suggestions,
            project: { productTypes: productTypes ?? [] },
            taskTypes,
            search,
            projectName: context.projectName,
            lookup,
            power,
          })
        : undefined,
    [!!context, context?.projectName, suggestions, productTypes, taskTypes, search, lookup, power],
  )
}
