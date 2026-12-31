import { useContext } from 'react'
import { EntityActionsMenuContext } from '@shared/containers/Actions/EntityActionsMenuContextInstance'

/** Builds the panel's "Review" item; undefined when there is none: no Review addon, several projects. */
export const useBuildReviewItem = (projectNames: (string | undefined)[]) => {
  const menu = useContext(EntityActionsMenuContext)
  return new Set(projectNames).size === 1 ? menu?.buildReviewItem : undefined
}
