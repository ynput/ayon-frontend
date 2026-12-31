import { useEffect, useRef } from 'react'
import NewListFromContext from '@pages/ProjectListsPage/components/NewListDialog/NewListFromContext'
import {
  EntityListsProvider,
  useEntityListsContext,
  type EntityListsContextType,
} from '@pages/ProjectListsPage/context'

export interface ReviewMenuRequest {
  id: number
  projectName: string
  /** opens one of the dialogs of the project's lists */
  open: (lists: EntityListsContextType) => void
}

const OpenOnce = ({ open }: Pick<ReviewMenuRequest, 'open'>) => {
  const lists = useEntityListsContext()
  const isOpened = useRef(false)
  useEffect(() => {
    if (isOpened.current) return
    isOpened.current = true
    open(lists)
  }, [open, lists])
  return null
}

/** The dialogs of the "Review" menu item, on any page. They bring the lists of the project they are for. */
export const ReviewMenuDialogs = ({ request }: { request: ReviewMenuRequest }) => (
  <EntityListsProvider key={request.id} projectName={request.projectName}>
    <OpenOnce open={request.open} />
    <NewListFromContext />
  </EntityListsProvider>
)
