import { useState, useMemo } from 'react'
import clsx from 'clsx'
import { Section } from '@ynput/ayon-react-components'
import {
  useDeleteAccessGroupMutation,
  useGetAccessGroupsQuery,
  type AccessGroupObject,
} from '@shared/api'
import NewAccessGroup from './NewAccessGroup'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { TableListHeader, type TableListHeaderItem } from '@shared/components/TableListHeader'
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
  const [search, setSearch] = useState<string>()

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

  const tableData = useMemo(
    () =>
      accessGroupList.map(
        ({ name, isProjectLevel }): SimpleTableRow => ({
          id: name,
          name,
          label: name,
          subRows: [],
          data: { id: name, isProjectLevel },
        }),
      ),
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

  const onDeleteGlobal = () => {
    if (!selection) return
    confirmDelete({
      label: 'Access group',
      accept: async () =>
        await deleteAccessGroup({ accessGroupName: selection.name, projectName: '_' }).unwrap(),
      message: 'Are you sure you want to delete this access group ?',
    })
  }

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
      onClick: onDeleteGlobal,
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
        command: async () =>
          confirmDelete({
            label: 'Access group',
            accept: async () =>
              await deleteAccessGroup({
                accessGroupName: name,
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

      <SimpleTableProvider
        rowSelection={selection ? { [selection.name]: true } : {}}
        onRowSelectionChange={(rows) => onSelectionChange(Object.keys(rows))}
      >
        <Container>
          <TableListHeader
            title="Access groups"
            menuItems={canCreateOrDelete ? menuItems : undefined}
            searchLabel="Search access groups"
            search={search}
            onSearch={setSearch}
          />
          <SimpleTable
            ariaLabel="Access groups"
            data={tableData}
            isLoading={isLoading}
            globalFilter={search}
            isMultiSelect={false}
            enableClickToDeselect={false}
            emptyMessage="No access groups found"
            emptyIcon="group"
            rowContextMenuBuilders={[getMenuItems]}
          >
            {(props, row) => (
              <SimpleTableCellTemplate
                {...props}
                className={clsx(props.className, {
                  'changed-project': row.original.data.isProjectLevel,
                })}
              />
            )}
          </SimpleTable>
        </Container>
      </SimpleTableProvider>
    </Section>
  )
}

export default AccessGroupList
