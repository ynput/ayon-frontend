import styled from 'styled-components'
import { useGetProjectDashboardQuery } from '@queries/getProjectDashboard'
import { memo } from 'react'

// the activity as a line from zero up to the highest value, stretched to the box: an svg instead of
// a chart.js chart per project row (chart.js was 69 KB gzip for this line)
const Sparkline = ({ className, values }: { className?: string; values: number[] }) => {
  const max = Math.max(1, ...values)
  const last = Math.max(values.length - 1, 1)
  // y in pixels of the 40px box: from 35 (zero) up to 5, where the chart.js chart drew it (the
  // projects table shows only about 4 to 36 of the box)
  const points = values.map((value, i) => `${(i / last) * 100},${35 - (value / max) * 30}`)
  return (
    <div className={className}>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img">
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke="#8B9198"
          strokeWidth={2}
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

  /* inset at the ends as the chart.js chart was */
  svg {
    display: block;
    width: calc(100% - 10px);
    height: 40px;
    margin: 0 5px;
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
