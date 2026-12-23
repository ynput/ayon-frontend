import { useState, useMemo } from 'react'
import { Button, TablePanel, Section, Toolbar, Spacer } from '@ynput/ayon-react-components'
import {
  useDeleteAccessGroupMutation,
  useGetAccessGroupsQuery,
  type AccessGroupObject,
} from '@shared/api'
import type { ColumnDef } from '@tanstack/react-table'
import NewAccessGroup from './NewAccessGroup'
import { RecordsTable, type ListTableRowContextMenuBuilder } from '@shared/containers'
import { confirmDelete } from '@shared/util'

interface AccessGroupListProps {
  // the studio's access groups without one
  projectName?: string
  selectedAccessGroup: AccessGroupObject | null
  onSelectAccessGroup: (accessGroup: AccessGroupObject) => void
  canCreateOrDelete?: boolean
}

const COLUMNS: ColumnDef<AccessGroupObject, any>[] = [
  { id: 'name', header: 'Access group', accessorKey: 'name' },
]

const AccessGroupList = ({
  projectName,
  selectedAccessGroup,
  onSelectAccessGroup,
  canCreateOrDelete,
}: AccessGroupListProps) => {
  const [showNewAccessGroup, setShowNewAccessGroup] = useState(false)

  // Load user list
  const { data: accessGroupList = [], isLoading } = useGetAccessGroupsQuery({
    projectName: projectName || '_',
  })

  const [deleteAccessGroup] = useDeleteAccessGroupMutation()

  // Selection
  const selection = useMemo(() => {
    for (const accessGroup of accessGroupList) {
      if (accessGroup.name === selectedAccessGroup?.name) return accessGroup
    }
  }, [selectedAccessGroup, accessGroupList])

  const onSelectionChange = ([selectedName]: string[]) => {
    const group = accessGroupList.find((group) => group.name === selectedName)
    if (!group) return
    onSelectAccessGroup({ name: group.name, isProjectLevel: group.isProjectLevel })
  }

  const onNewAccessGroup = (name?: string) => {
    // close form
    setShowNewAccessGroup(false)
    // closed without creating one
    if (!name) return
    // select new access group
    onSelectAccessGroup({ name, isProjectLevel: true })
  }

  // Render

  const onDeleteGlobal = () => {
    if (!selection) return
    confirmDelete({
      label: 'Access group',
      accept: async () =>
        await deleteAccessGroup({ accessGroupName: selection.name, projectName: '_' }).unwrap(),
      message: 'Are you sure you want to delete this access group ?',
    })
  }

  const getMenuItems: ListTableRowContextMenuBuilder<AccessGroupObject> = (_e, { row }) => {
    const group = row.original
    return [
      {
        label: 'Clear overrides',
        icon: 'clear',
        disabled: !group.isProjectLevel,
        command: async () =>
          confirmDelete({
            header: 'Clear project overrides',
            deleteLabel: 'Clear',
            label: 'Project overrides',
            accept: async () =>
              await deleteAccessGroup({
                accessGroupName: group.name,
                // only a project has overrides
                projectName: projectName as string,
              }).unwrap(),
            message:
              'Are you sure you want to delete all project override settings for this access group?',
          }),
      },
      {
        label: 'Delete',
        icon: 'delete',
        command: async () =>
          confirmDelete({
            label: 'Access group',
            accept: async () =>
              await deleteAccessGroup({
                accessGroupName: group.name,
                projectName: '_',
              }).unwrap(),
            message: 'Are you sure you want to delete this access group ?',
          }),
        danger: true,
      },
    ]
  }

  return (
    <Section style={{ maxWidth: 400, flex: 2 }}>
      {showNewAccessGroup && (
        <NewAccessGroup onClose={onNewAccessGroup} accessGroupList={accessGroupList} />
      )}

      {canCreateOrDelete && (
        <Toolbar>
          <Button
            label="New access group"
            onClick={() => setShowNewAccessGroup(true)}
            icon="group_add"
          />
          <Spacer />
          <Button
            label="Delete access group"
            onClick={onDeleteGlobal}
            icon="delete"
            disabled={!selection}
          />
        </Toolbar>
      )}

      <TablePanel>
        <RecordsTable
          ariaLabel="Access groups"
          data={accessGroupList}
          columns={COLUMNS}
          getRowId={(group) => group.name}
          isLoading={isLoading}
          loadingRows={5}
          selectedRows={selection ? [selection.name] : []}
          onSelectedRowsChange={onSelectionChange}
          getRowClassName={(group) => (group.isProjectLevel ? 'changed-project' : undefined)}
          selectOnContextMenu={false}
          rowContextMenuBuilders={[getMenuItems]}
        />
      </TablePanel>
    </Section>
  )
}

export default AccessGroupList
