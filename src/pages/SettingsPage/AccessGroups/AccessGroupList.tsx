import { useState, useMemo } from 'react'
import clsx from 'clsx'
import { Section } from '@ynput/ayon-react-components'
import {
  useDeleteAccessGroupMutation,
  useGetAccessGroupsQuery,
  type AccessGroupObject,
} from '@shared/api'
import NewAccessGroup from './NewAccessGroup'
import SearchableList from '@containers/SearchableList'
import type { SimpleTableRowContextMenuBuilder } from '@shared/containers/SimpleTable'
import type { TableListHeaderItem } from '@shared/components/TableListHeader'
import { confirmDelete } from '@shared/util'

interface AccessGroupListProps {
  // the studio's access groups without one
  projectName?: string
  selectedAccessGroup: AccessGroupObject | null
  onSelectAccessGroup: (accessGroup: AccessGroupObject) => void
  canCreateOrDelete?: boolean
}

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

  const rows = useMemo(
    () =>
      accessGroupList.map(({ name, isProjectLevel }) => ({
        id: name,
        label: name,
        className: clsx({ 'changed-project': isProjectLevel }),
        data: { id: name, isProjectLevel },
      })),
    [accessGroupList],
  )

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

  // the group itself, not only a project's overrides
  const onDeleteGlobal = (accessGroupName: string) =>
    confirmDelete({
      label: 'Access group',
      accept: async () => await deleteAccessGroup({ accessGroupName, projectName: '_' }).unwrap(),
      message: 'Are you sure you want to delete this access group ?',
    })

  // the actions in the header of the list
  const menuItems: TableListHeaderItem[] = [
    {
      id: 'new',
      label: 'New access group',
      icon: 'add',
      isPinned: true,
      onClick: () => setShowNewAccessGroup(true),
    },
    {
      id: 'delete',
      label: 'Delete access group',
      icon: 'delete',
      danger: true,
      disabled: !selection,
      onClick: () => selection && onDeleteGlobal(selection.name),
    },
  ]

  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { row }) => {
    const { name, data } = row.original
    return [
      {
        label: 'Clear overrides',
        icon: 'clear',
        disabled: !data.isProjectLevel,
        command: async () =>
          confirmDelete({
            header: 'Clear project overrides',
            deleteLabel: 'Clear',
            label: 'Project overrides',
            accept: async () =>
              await deleteAccessGroup({
                accessGroupName: name,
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
        command: () => onDeleteGlobal(name),
        danger: true,
      },
    ]
  }

  return (
    <Section>
      {showNewAccessGroup && (
        <NewAccessGroup onClose={onNewAccessGroup} accessGroupList={accessGroupList} />
      )}

      <SearchableList
        title="Access groups"
        searchLabel="Search access groups"
        menuItems={canCreateOrDelete ? menuItems : undefined}
        rows={rows}
        isLoading={isLoading}
        selection={selection ? [selection.name] : []}
        onSelectionChange={onSelectionChange}
        isMultiSelect={false}
        enableClickToDeselect={false}
        emptyMessage="No access groups found"
        emptyIcon="group"
        rowContextMenuBuilders={[getMenuItems]}
      />
    </Section>
  )
}

export default AccessGroupList
