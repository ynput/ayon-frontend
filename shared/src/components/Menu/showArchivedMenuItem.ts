interface ShowArchivedMenuItemArgs {
  showArchived: boolean
  onToggle: (showArchived: boolean) => void
  id?: string
  label?: string
}

// a "Show archived" toggle for table header menus (projects, lists, bundles)
export const buildShowArchivedMenuItem = ({
  showArchived,
  onToggle,
  id = 'show-archived',
  label = 'Show archived',
}: ShowArchivedMenuItemArgs) => ({
  id,
  label,
  icon: 'inventory_2',
  onClick: () => onToggle(!showArchived),
  selected: showArchived,
  active: showArchived,
})
