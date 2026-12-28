import styled from 'styled-components'
import { useGetProjectDashboardQuery } from '@queries/getProjectDashboard'
import { memo } from 'react'
import clsx from 'clsx'

// the activity as a line from zero up to the highest value, stretched to the box. Projects with
// activity stand out: a project without any gets a faint line.
const Sparkline = ({ className, values }: { className?: string; values: number[] }) => {
  const max = Math.max(1, ...values)
  const last = Math.max(values.length - 1, 1)
  // y in pixels of the 40px box: from 34 (zero) up to 6 (the projects table shows only about 4 to 36
  // of the box)
  const points = values.map((value, i) => `${(i / last) * 100},${34 - (value / max) * 28}`)
  return (
    <div className={clsx(className, { active: values.some((value) => value > 0) })}>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img">
        <polyline
          points={points.join(' ')}
          fill="none"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}

const SparklineStyled = styled(Sparkline)`
  width: 100%;
  height: 100%;
  min-height: 40px;
  max-height: 40px;

  svg {
    display: block;
    width: 100%;
    height: 40px;
  }

  polyline {
    stroke: var(--md-sys-color-outline-variant);
  }

  &.active polyline {
    stroke: var(--md-sys-color-primary);
  }
`

interface ProjectHeartbeatProps {
  projectName: string
}

const ProjectHeartbeat = ({ projectName }: ProjectHeartbeatProps) => {
  const {
    data = {},
    isFetching,
    isError,
  } = useGetProjectDashboardQuery({ projectName, panel: 'activity' })

  let { activity } = data as { activity?: number[] }

  if (isError || isFetching) {
    activity = [0, 0]
  }

  return <SparklineStyled values={activity ?? []} />
}

export default memo(ProjectHeartbeat)
