// The details panel and its slide out, with code that loads the first time a panel opens.
// The panel brings the activity feed, the comment editor, emoji data and markdown, which a page
// does not need until an entity is selected. Same props as DetailsPanel and DetailsPanelSlideOut.
import { useEffect, type ComponentProps } from 'react'
import { useDetailsPanelContext } from '@shared/context'
import { afterStartup } from '@shared/util/afterStartup'
import { lazyComponent } from '@shared/util/lazyComponent'
import type { DetailsPanel as DetailsPanelType } from './DetailsPanel'
import type { DetailsPanelSlideOutProps } from './components/DetailsPanelSlideOut/DetailsPanelSlideOut'

type DetailsPanelProps = ComponentProps<typeof DetailsPanelType>

const DetailsPanelCode = lazyComponent<DetailsPanelProps>(() =>
  import('./DetailsPanel').then((m) => m.DetailsPanel),
)
const DetailsPanelSlideOutCode = lazyComponent<DetailsPanelSlideOutProps>(() =>
  import('./components/DetailsPanelSlideOut/DetailsPanelSlideOut').then(
    (m) => m.DetailsPanelSlideOut,
  ),
)

export const LazyDetailsPanel = (props: DetailsPanelProps) => {
  const { entities } = useDetailsPanelContext()

  // a page with a details panel will most likely open it: download it once the page is idle
  useEffect(() => afterStartup(() => void DetailsPanelCode.preload()), [])

  // same checks as DetailsPanel, so a closed panel downloads nothing
  if (!props.isOpen && !entities) return null
  if (!props.entityType && !entities) return null

  return <DetailsPanelCode {...props} />
}

export const LazyDetailsPanelSlideOut = (props: DetailsPanelSlideOutProps) => {
  const { slideOut } = useDetailsPanelContext()
  if (!slideOut?.entityType || !slideOut.entityId || !slideOut.projectName) return null

  return <DetailsPanelSlideOutCode {...props} />
}
