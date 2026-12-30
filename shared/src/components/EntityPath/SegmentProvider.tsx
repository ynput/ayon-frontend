import { forwardRef, MouseEvent } from 'react'
import { ActiveSegment } from './EntityPath.styled'
import clsx from 'clsx'
import { PathSegment } from './EntityPath'
import { useCreateContextMenu } from '@shared/containers/ContextMenu/useCreateContextMenu'
import { useEntityActionsMenuItems } from '@shared/containers/Actions/useEntityActionsMenuItems'
import { copyToClipboard } from '@shared/util'
import { useDetailsPanelContext } from '@shared/context'

interface SegmentProviderProps extends React.HTMLAttributes<HTMLDivElement> {
  segment?: PathSegment
  isOpen?: boolean
  scope: string
  projectName: string
}

const SegmentProvider = forwardRef<HTMLDivElement, SegmentProviderProps>(
  ({ children, segment, isOpen, scope, projectName, ...props }, ref) => {
    const { openSlideOut } = useDetailsPanelContext()
    // products, projects and workfiles have no details panel to open
    const isLinkable =
      segment?.type !== 'product' && segment?.type !== 'project' && segment?.type !== 'workfile'

    const handleClick = () => {
      if (!isLinkable) return

      const { type: entityType, id: entityId } = segment || {}

      if (!entityType || !entityId) return
      if (entityType === 'project' || entityType === 'product' || entityType === 'workfile') return

      openSlideOut({
        entityType,
        entityId,
        projectName,
      })
    }

    const buildActionsItems = useEntityActionsMenuItems()

    const buildContextMenu = ({ id, type, subType, hasReviewables }: PathSegment) => [
      ...buildActionsItems([{ id, projectName, entityType: type, subType, hasReviewables }]),
      {
        label: `ID: ${id}`,
        icon: 'content_copy',
        command: () => copyToClipboard(id),
      },
    ]

    const [contextMenuShow] = useCreateContextMenu()

    const handleOnContext = (e: MouseEvent<HTMLDivElement>) => {
      if (!segment) return
      const menu = buildContextMenu(segment)

      contextMenuShow(e, menu)
    }

    return (
      <ActiveSegment
        onClick={handleClick}
        onContextMenu={handleOnContext}
        className={clsx({ link: isLinkable, open: isOpen })}
        {...props}
        ref={ref}
      >
        {children}
      </ActiveSegment>
    )
  },
)

export default SegmentProvider
