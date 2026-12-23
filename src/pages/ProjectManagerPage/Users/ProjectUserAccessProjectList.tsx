import { useMemo } from 'react'
import type { ExpandedState } from '@tanstack/react-table'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'
import { PanelTitle } from '@containers/PanelTitle.styled'
import { ProjectNode } from '@shared/api'
import { getProjectDisplayName } from '@shared/util'
import { UserPermissions, UserPermissionsEntity } from '@hooks/useUserProjectPermissions'

type Props = {
  projects: ProjectNode[]
  selection: string[]
  isLoading: boolean
  userPermissions: UserPermissions
  onSelectionChange: (selection: string[]) => void
}

const NOT_EXPANDED: ExpandedState = {}
const noExpand = () => {}

const ProjectUserAccessProjectList = ({
  projects,
  isLoading,
  selection,
  userPermissions,
  onSelectionChange,
}: Props) => {
  // active first, then editable, then by display name
  const rows = useMemo(
    () =>
      projects
        .map((project) => {
          const name = getProjectDisplayName(project)
          const canEdit = userPermissions.canEdit(UserPermissionsEntity.access, project.name)
          const canView = userPermissions.canView(UserPermissionsEntity.access, project.name)
          const label =
            name +
            (project.skeleton ? ' (planning)' : '') +
            (!canEdit && canView ? ' (read only)' : '')
          const row: SimpleTableRow = {
            id: project.name,
            name: project.name,
            label,
            badge: project.code,
            inactive: !project.active || !(canEdit || canView),
            subRows: [],
            data: { id: project.name },
          }
          return { row, name, rank: (project.active ? 10 : -10) + (canEdit ? 1 : -1) }
        })
        .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name))
        .map(({ row }) => row),
    [projects, userPermissions],
  )

  return (
    <Container>
      <PanelTitle>Projects</PanelTitle>
      <SimpleTableProvider
        rowSelection={Object.fromEntries(selection.map((name) => [name, true]))}
        onRowSelectionChange={(next) => onSelectionChange(Object.keys(next).filter((n) => next[n]))}
        expanded={NOT_EXPANDED}
        setExpanded={noExpand}
      >
        <SimpleTable data={rows} isLoading={isLoading} enableClickToDeselect={false} />
      </SimpleTableProvider>
    </Container>
  )
}

export default ProjectUserAccessProjectList
