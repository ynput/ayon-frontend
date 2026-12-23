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
          // legacy tables in every tab take the standard row height (index.scss)
          className="standard-rows"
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
          className="standard-rows"
          style={{
            alignItems: 'start',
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
