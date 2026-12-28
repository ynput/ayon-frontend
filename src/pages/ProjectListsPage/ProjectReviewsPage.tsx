// this is basically a wrapper around ProjectListsPage
// In this page we determine if the review addon is in the bundle
// and if so, we render the ProjectListsPage otherwise show a splash screen that says why not

import { FC } from 'react'
import ProjectListsPage from '.'
import PageSkeleton from '@components/PageSkeleton'
import SplashWrapperPage from '@components/SplashWrapperPage'

interface ProjectReviewsPageProps {
  projectName: string
  hasReviewAddon: boolean
  isLoadingAccess: boolean
}

const ProjectReviewsPage: FC<ProjectReviewsPageProps> = ({
  projectName,
  hasReviewAddon,
  isLoadingAccess,
}) => {
  if (isLoadingAccess) return <PageSkeleton />

  if (hasReviewAddon) {
    return (
      <ProjectListsPage projectName={projectName} entityListTypes={['review-session']} isReview />
    )
  }

  return (
    <SplashWrapperPage
      label="Review Sessions"
      description="Powerful playlists, detailed annotations and streamlined feedback for efficient review and collaboration."
      addon={{ icon: 'subscriptions', name: 'review' }}
      features={{
        playback: {
          icon: 'speed',
          bullet: 'Fast, frame-accurate playback with no lag.',
        },
        annotations: {
          icon: 'draw',
          bullet: 'Creative drawing and held-frame annotations.',
        },
        comparison: {
          icon: 'compare_arrows',
          bullet: 'Side-by-side and overlay version comparison.',
        },
        controls: {
          icon: 'tune',
          bullet: 'Extensive view controls and skipable handles.',
        },
        syncedReviews: {
          icon: 'sync',
          bullet: 'Real-time synced sessions for collaborative review.',
        },
      }}
    />
  )
}

export default ProjectReviewsPage
