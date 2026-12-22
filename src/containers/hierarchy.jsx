import { useMemo, useState } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import styled from 'styled-components'
import { Section, Toolbar } from '@ynput/ayon-react-components'
import { MultiSelect } from 'primereact/multiselect'
import { DetailsDialog } from '@shared/components'
import SearchInput from '@components/SearchInput'
import NoEntityFound from '@components/NoEntityFound'
import SimpleTable, {
  Container,
  SimpleTableCellTemplate,
  SimpleTableProvider,
} from '@shared/containers/SimpleTable'
import { filterHierarchyRows } from '@shared/containers/Slicer/util/hierarchyFilter'
import { useProjectContext, useProjectFoldersContext } from '@shared/context'
import { useHierarchyTable } from '@shared/hooks'
import { getRequestErrorString } from '@shared/util'
import { setFocusedFolders, setSelectedVersions, updateExpandedFolders } from '@state/context'
import { openViewer } from '@/features/viewer'
import HierarchyExpandFolders from './HierarchyExpandFolders'
import { PanelTitle } from './PanelTitle.styled'

// the placeholder reads like the filter input next to it, on the same baseline
const FolderTypeSelect = styled(MultiSelect)`
  .p-multiselect-label {
    padding-top: 5px;
    padding-bottom: 5px;
  }

  .p-multiselect-label.p-placeholder {
    color: var(--md-sys-color-outline);
  }
`

const Hierarchy = ({ style = {}, onOpenVersionUpload }) => {
  const projectName = useSelector((state) => state.project.name)
  const expandedFolders = useSelector((state) => state.context.expandedFolders)
  const focusedFolders = useSelector((state) => state.context.focused.folders)

  const dispatch = useDispatch()
  const [query, setQuery] = useState('')
  const [selectedFolderTypes, setSelectedFolderTypes] = useState([])
  const [showDetail, setShowDetail] = useState(false)

  //
  // Folder types
  //

  const { folderTypes } = useProjectContext()
  const folderTypeList = folderTypes.map(({ name }) => ({ label: name, value: name }))

  // Custom "selected folder type" render template for the multiselect
  // component

  const selectedTypeTemplate = (option) => {
    if (option) {
      const folder_type_label = option ? option.replace(/[a-z]/g, '') : '??'
      return <span style={{ marginRight: '8px' }}>{folder_type_label}</span>
    }
    // nothing selected: the multiselect shows its placeholder
    return null
  }

  //
  // Folders
  //

  const { getFolderById, getParentFolderIds, isLoading, isSuccess, error } =
    useProjectFoldersContext()
  const { data } = useHierarchyTable({ projectName, folderTypes, includeColors: true })

  const rows = useMemo(() => {
    if (!selectedFolderTypes.length) return data
    return filterHierarchyRows(data, {
      conditions: [{ key: 'folderType', operator: 'in', value: selectedFolderTypes }],
    })
  }, [data, selectedFolderTypes])

  // set focused folders and remove any focused tasks
  const selectFolders = (ids) => {
    const subTypes = ids.map((id) => getFolderById(id)?.folderType)
    dispatch(setFocusedFolders({ ids, subTypes }))
  }

  // viewer open
  const viewerIsOpen = useSelector((state) => state.viewer.isOpen)

  const openInViewer = (id, quickView) => {
    if (id && !viewerIsOpen) {
      dispatch(openViewer({ folderId: id, projectName: projectName, quickView }))
    }
  }

  const getMenuItems = (_e, { rowId, selectedRows: selected }) => {
    // the menu acts on the selected folders
    if (!focusedFolders.includes(rowId)) selectFolders([rowId])

    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => openInViewer(selected[0], false),
      },
      {
        label: 'Upload version',
        icon: 'upload',
        command: () => onOpenVersionUpload?.({ folderId: selected[0] }),
        disabled: selected.length !== 1,
        hidden: !onOpenVersionUpload,
      },
      {
        label: 'Add to list (deprecated)',
        icon: 'list_alt_add',
        disabled: true,
      },
      {
        label: 'Detail',
        command: () => setShowDetail(true),
        icon: 'database',
      },
      {
        label: 'View all versions as latest',
        command: () => dispatch(setSelectedVersions({})),
        icon: 'upgrade',
      },
    ]
  }

  return (
    <>
      <Section style={style}>
        <Toolbar>
          {/* in a narrow pane the folder types give way before the filter becomes unreadable */}
          <SearchInput
            style={{ flex: '1 1 0', minWidth: 128 }}
            placeholder="Filter folders"
            disabled={!projectName || isLoading}
            value={query}
            onChange={(evt) => setQuery(evt.target.value)}
          />

          <FolderTypeSelect
            value={selectedFolderTypes}
            options={folderTypeList}
            placeholder="Folder types"
            showClear={true}
            optionLabel="label"
            disabled={!projectName || isLoading}
            selectedItemTemplate={selectedTypeTemplate}
            onChange={(e) => setSelectedFolderTypes(e.value || [])}
            style={{ flexBasis: 150, flexShrink: 1, minWidth: 0 }}
          />
        </Toolbar>

        <Container>
          <PanelTitle>Hierarchy</PanelTitle>
          {!isLoading && !error && !rows.length ? (
            <NoEntityFound type="folder" />
          ) : (
            <SimpleTableProvider
              rowSelection={Object.fromEntries(focusedFolders.map((id) => [id, true]))}
              onRowSelectionChange={(selection) => selectFolders(Object.keys(selection))}
              expanded={expandedFolders}
              setExpanded={(updater) => dispatch(updateExpandedFolders(updater))}
            >
              <SimpleTable
                data={rows}
                isLoading={isLoading}
                error={error && getRequestErrorString(error)}
                isExpandable
                enableClickToDeselect={false}
                globalFilter={query}
                rowContextMenuBuilders={[getMenuItems]}
              >
                {(props, row) => (
                  <SimpleTableCellTemplate
                    {...props}
                    pt={{ text: { title: row.original.name } }}
                    onKeyDown={(e) => {
                      if (e.key !== ' ') return props.onKeyDown(e)
                      e.preventDefault()
                      e.stopPropagation()
                      openInViewer(focusedFolders[0] || row.id, true)
                    }}
                  />
                )}
              </SimpleTable>
            </SimpleTableProvider>
          )}
        </Container>
      </Section>
      <DetailsDialog
        projectName={projectName}
        entityType="folder"
        entityIds={focusedFolders}
        visible={showDetail}
        onHide={() => setShowDetail(false)}
      />
      <HierarchyExpandFolders
        getParentFolderIds={getParentFolderIds}
        isSuccess={isSuccess}
        focusedFolders={focusedFolders}
      />
    </>
  )
}

export default Hierarchy
