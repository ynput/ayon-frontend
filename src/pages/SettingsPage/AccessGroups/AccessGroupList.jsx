import { useState, useMemo } from 'react'
import { Button, TablePanel, Section, Toolbar, Spacer } from '@ynput/ayon-react-components'
import { useDeleteAccessGroupMutation, useGetAccessGroupsQuery } from '@shared/api'
import NewAccessGroup from './NewAccessGroup'
import { RecordsTable } from '@shared/containers'
import { confirmDelete } from '@shared/util'

const COLUMNS = [{ id: 'name', header: 'Access group', accessorKey: 'name' }]

const AccessGroupList = ({
  projectName,
  selectedAccessGroup,
  onSelectAccessGroup,
  canCreateOrDelete,
}) => {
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

  const onSelectionChange = ([selectedName]) => {
    const { name, isProjectLevel } = accessGroupList.find((group) => group.name === selectedName)
    onSelectAccessGroup?.({ name, isProjectLevel })
  }

  const onNewAccessGroup = (name) => {
    // close form
    setShowNewAccessGroup(false)
    // closed without creating one
    if (!name) return
    // select new access group
    onSelectAccessGroup({ name, isProjectLevel: true })
  }

  // Render

  const globalGroupPayload = {
    label: 'Access group',
    accept: async () =>
      await deleteAccessGroup({ accessGroupName: selection.name, projectName: '_' }).unwrap(),
    message: 'Are you sure you want to delete this access group ?',
  }

  const onDeleteGlobal = async () => confirmDelete(globalGroupPayload)

  const getMenuItems = (_e, { row }) => {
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
              await deleteAccessGroup({ accessGroupName: group.name, projectName }).unwrap(),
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
