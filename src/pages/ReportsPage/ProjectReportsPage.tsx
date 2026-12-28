// The Reports tab without the reports addon's project.page: its legacy page (an older reports
// addon that still exposes the legacy `Reports` module) or the splash screen, which says why the
// page is missing (not installed, not in the bundle, or in the bundle but its page didn't load).

import { FC } from 'react'
import ReportsPage from './ReportsPage'
import SplashWrapperPage from '@components/SplashWrapperPage'
import { useRemoteModules } from '@shared/context'

interface ProjectReportsPageProps {
  projectName: string
}

const ProjectReportsPage: FC<ProjectReportsPageProps> = ({ projectName }) => {
  const { modules } = useRemoteModules()

  // the bundle's reports addon still has the legacy page
  const reportsRemote = modules.find((m) => m.addonName === 'reports')
  const hasLegacyPage = !!reportsRemote?.modules.reports?.includes('Reports')

  const splash = (
    <SplashWrapperPage
      label="Reports & Insights"
      splashImage="/splash/reports-splash.png"
      description="Visualize project data with custom charts. Track progress, monitor statuses, and export metrics."
      addon={{ icon: 'analytics', name: 'reports' }}
      features={{
        chartTypes: {
          icon: 'bar_chart',
          bullet: 'Build bar, line, pie, and card charts.',
        },
        timelineTracking: {
          icon: 'timeline',
          bullet: 'Track historical changes and see progress over time.',
        },
        hierarchySlicer: {
          icon: 'filter_alt',
          bullet: 'Filter by project hierarchy, assignee, status, or task type.',
        },
        exportReports: {
          icon: 'picture_as_pdf',
          bullet: 'Export custom-branded PDF documents or download raw CSV data.',
        },
        viewsSupport: {
          icon: 'bookmark',
          bullet: 'Create custom dashboards that can be saved and shared with team members.',
        },
      }}
    />
  )

  if (hasLegacyPage) return <ReportsPage projectName={projectName} unavailable={splash} />

  return splash
}

export default ProjectReportsPage
