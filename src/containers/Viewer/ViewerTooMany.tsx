import { useState } from 'react'
import { Button, Icon } from '@ynput/ayon-react-components'
import { useAppSelector } from '@state/store'
import { MAX_VIEWER_VERSIONS } from '@state/viewer'
import { useExecuteActionMutation } from '@shared/api'
import { usePowerpack } from '@shared/context'
import { useGetBundleAddon } from '@shared/hooks'
import { openReviewSession } from '@pages/ProjectListsPage/util/openReviewSession'
import { useReviewSessionEntities } from './useReviewSessionEntities'
import * as Styled from './Viewer.styled'

// the first Review version that makes sessions from folders and tasks
const REVIEW_MIN_VERSION = '0.5.0'

// What the viewer shows for a selection over its limit: nothing is loaded, a review session can
// open all of it.
const ViewerTooMany = ({ onClose }: { onClose?: () => void }) => {
  const projectName = useAppSelector((state) => state.viewer.projectName)
  const targets = useAppSelector((state) => state.viewer.tooManyTargets) ?? []
  const { setPowerpackDialog } = usePowerpack()
  const { getBundleAddonVersion } = useGetBundleAddon()
  const reviewAddonVersion = getBundleAddonVersion('review', { minVersion: REVIEW_MIN_VERSION })
  const [executeAction] = useExecuteActionMutation()
  const getEntities = useReviewSessionEntities()
  const [isOpening, setIsOpening] = useState(false)

  const handleOpenReview = async () => {
    if (!reviewAddonVersion) {
      setPowerpackDialog({ addon: 'review', feature: 'timeline' })
      return
    }
    if (!projectName) return
    setIsOpening(true)
    const opened = await openReviewSession({
      executeAction,
      projectName,
      reviewAddonVersion,
      ...(await getEntities(projectName, targets)),
    })
    setIsOpening(false)
    if (opened) onClose?.()
  }

  return (
    <Styled.Message>
      <h2>{targets.length} items is too many for the viewer</h2>
      <p>It plays up to {MAX_VIEWER_VERSIONS}.</p>
      <Styled.MessageButtons>
        {onClose && <Button onClick={onClose} label="Close" variant="text" />}
        <Button
          variant="filled"
          icon="subscriptions"
          onClick={handleOpenReview}
          disabled={isOpening}
        >
          Open in review session
          {!reviewAddonVersion && <Icon icon="bolt" />}
        </Button>
      </Styled.MessageButtons>
    </Styled.Message>
  )
}

export default ViewerTooMany
