import type { CSSProperties, ReactNode } from 'react'
import { Section, Toolbar } from '@ynput/ayon-react-components'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { PROJECTS_LIST_WIDTH_KEY } from '@shared/containers/ProjectsTable'

interface ProjectManagerPageLayoutProps {
  projectList?: ReactNode
  children?: ReactNode
  // renders only the children, for a page that has its own layout
  passthrough?: boolean
  toolbar?: ReactNode
  sectionStyle?: CSSProperties
  style?: CSSProperties
}

const ProjectManagerPageLayout = ({
  projectList,
  children,
  passthrough,
  toolbar,
  sectionStyle,
  style,
}: ProjectManagerPageLayoutProps) => {
  if (passthrough) return <>{children}</>

  if (!projectList) {
    return (
      <main>
        <Section
          style={{
            alignItems: 'start',
            ...sectionStyle,
          }}
        >
          {toolbar && <Toolbar>{toolbar}</Toolbar>}
          {children}
        </Section>
      </main>
    )
  }
  return (
    <Splitter
      style={{
        overflow: 'hidden',
        height: '100%',
        padding: 8,
        position: 'relative',
        ...style,
      }}
      stateKey={PROJECTS_LIST_WIDTH_KEY}
      stateStorage="local"
    >
      <SplitterPanel size={15}>{projectList}</SplitterPanel>
      <SplitterPanel size={100} style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
        <Section
          style={{
            alignItems: 'start',
            // not wider than its panel: a table that fits its columns would resize it, over and over
            minWidth: 0,
            ...sectionStyle,
          }}
        >
          {toolbar && <Toolbar>{toolbar}</Toolbar>}
          {children}
        </Section>
      </SplitterPanel>
    </Splitter>
  )
}

export default ProjectManagerPageLayout
