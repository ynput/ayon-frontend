import { useState, useMemo, useRef } from 'react'
import { useSelector, useDispatch } from 'react-redux'
import { toast } from 'react-toastify'
import { Section, Toolbar } from '@ynput/ayon-react-components'
import { Column } from 'primereact/column'
import { TreeTable } from 'primereact/treetable'
import { MultiSelect } from 'primereact/multiselect'
import { EntityIcon, DetailsDialog } from '@shared/components'
import SearchInput from '@components/SearchInput'
import { useGetFolderHierarchyQuery } from '@shared/api'
import { useCreateContextMenu } from '@shared/containers/ContextMenu'
import { useTableKeyboardNavigation, extractIdFromClassList } from '@shared/containers/Feed'
import { setFocusedFolders, setExpandedFolders, setSelectedVersions } from '@state/context'
import HierarchyExpandFolders from './HierarchyExpandFolders'
import { FlatHeaderTablePanel } from './FlatHeaderTablePanel.styled'
import { openViewer } from '@/features/viewer'
import {
  COMPARE_MENU_ITEM,
  isCompareKey,
  useCompareInViewer,
} from '@containers/Viewer/useCompareInViewer'
import clsx from 'clsx'
import styled from 'styled-components'
import useTableLoadingData from '@hooks/useTableLoadingData'
import { useGetBundleAddon } from '@shared/hooks'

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

// Cell component that uses EntityIcon for proper icon/color from anatomy
const HierarchyCell = ({ label, name, folderType }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
    <EntityIcon entity={{ entityType: 'folder', subType: folderType }} />
    <span
      title={name}
      style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
    >
      {label || name}
    </span>
  </span>
)

const filterHierarchy = (text, folder) => {
  let result = []
  if (!folder) return []
  for (const item of folder) {
    if (item.name && (!text || item.name.toLowerCase().includes(text.toLowerCase()))) {
      const newChildren = filterHierarchy(false, item.children)
      result.push({
        key: item.id,
        children: newChildren,
        data: {
          name: item.name,
          label: item.label,
          status: item.status,
          folderType: item.folderType,
          hasTasks: item.hasTasks,
          parents: item.parents,
          body: <HierarchyCell label={item.label} name={item.name} folderType={item.folderType} />,
        },
      })
    } else if (item.children) {
      const newChildren = filterHierarchy(text, item.children)
      if (newChildren.length > 0) {
        result.push({
          key: item.id,
          children: newChildren,
          data: {
            name: item.name,
            label: item.label,
            status: item.status,
            folderType: item.folderType,
            hasTasks: item.hasTasks,
            parents: item.parents,
            body: (
              <HierarchyCell label={item.label} name={item.name} folderType={item.folderType} />
            ),
          },
        })
      }
    }
  }
  return result
}

const Hierarchy = (props) => {
  const projectName = useSelector((state) => state.project.name)
  const foldersOrder = useSelector((state) => state.project.foldersOrder || [])
  const folderTypeList = foldersOrder.map((f) => ({ label: f, value: f }))
  const expandedFolders = useSelector((state) => state.context.expandedFolders)
  const focusedFolders = useSelector((state) => state.context.focused.folders)

  const dispatch = useDispatch()
  const [query, setQuery] = useState('')
  const [selectedFolderTypes, setSelectedFolderTypes] = useState([])
  const [showDetail, setShowDetail] = useState(false)

  //
  // Folder types
  //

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
  // Hooks
  //

  // Fetch the hierarchy data from the server, when the project changes
  // or when user changes the folder types to be displayed
  const {
    data = {},
    isError,
    error,
    isFetching,
    isSuccess,
  } = useGetFolderHierarchyQuery({ projectName }, { skip: !projectName })

  const hierarchyData = data.hierarchy || []

  // We already have the data, so we can do the client-side filtering
  // and tree transformation

  const parents = useMemo(() => {
    if (!hierarchyData) return []

    const result = {}

    const crawl = (folder, ex) => {
      const parents = [...(ex || []), folder.parentId]
      result[folder.id] = parents
      if (folder.children) {
        folder.children.forEach((child) => {
          crawl(child, parents)
        })
      }
    }

    hierarchyData.forEach((folder) => {
      crawl(folder)
    })

    return result
  }, [hierarchyData])

  let treeData = useMemo(() => {
    if (!hierarchyData) return []
    return filterHierarchy(query, hierarchyData)
  }, [hierarchyData, query, isFetching])

  function filterArray(arr = [], filter = []) {
    return arr
      .map((item) => {
        const children = filterArray(item.children, filter)
        if (filter.includes(item.data.folderType) || children.length > 0) {
          return {
            ...item,
            children,
          }
        }
        return null
      })
      .filter((item) => item !== null)
  }

  const createDataObject = (data = []) => {
    let hierarchyObject = {}

    data.forEach((item) => {
      hierarchyObject[item.id] = { ...item, isLeaf: !item.children?.length }

      if (item.children?.length > 0) {
        hierarchyObject = { ...hierarchyObject, ...createDataObject(item.children) }
      }
    })

    return hierarchyObject
  }

  const hierarchyObjectData = useMemo(() => {
    if (hierarchyData) {
      return createDataObject(hierarchyData)
    }
  }, [hierarchyData, isFetching])

  const treeDataFlat = useMemo(() => {
    if (selectedFolderTypes.length) {
      const filtered = filterArray(treeData, selectedFolderTypes)

      return filtered
    }
  }, [treeData, selectedFolderTypes, isFetching])

  if (treeDataFlat) {
    treeData = treeDataFlat
  }

  //
  // Selection
  //

  // Transform the plain list of focused folder ids to a map
  // {id: true}, which is needed for the Treetable

  const selectedFolders = useMemo(() => {
    if (!focusedFolders) return []
    const r = {}
    for (const tid of focusedFolders) r[tid] = true
    return r
  }, [focusedFolders, isFetching])

  // Set breadcrumbs on row click (the latest selected folder,
  // will be the one that is displayed in the breadcrumbs)

  const onFocus = (event) => {
    const id = extractIdFromClassList(event.target.classList)
    if (!id) return
    // Focus handling - node lookup for potential future use
    hierarchyObjectData[id]
  }

  // Update the folder selection in the project context

  const onSelectionChange = (event) => {
    const selection = Object.keys(event.value)
    const subTypes = selection.map((id) => hierarchyObjectData[id].folderType)
    // set focused folders and remove any focused tasks
    dispatch(setFocusedFolders({ ids: selection, subTypes: subTypes }))

    // for each selected folder, if isLeaf then set expandedFolders
    const newExpandedFolders = {}
    selection.forEach((id) => {
      if (hierarchyObjectData[id].isLeaf) {
        newExpandedFolders[id] = true
      }
    })

    let oldExpandedFolders = { ...expandedFolders }
    // filter out the old expanded folders that are isLeaf
    oldExpandedFolders = Object.fromEntries(
      Object.keys(oldExpandedFolders)
        .filter((id) => !hierarchyObjectData[id] || !hierarchyObjectData[id].isLeaf)
        .map((id) => [id, true]),
    )

    // merge the two
    const mergedExpandedFolders = { ...oldExpandedFolders, ...newExpandedFolders }

    // update redux
    dispatch(setExpandedFolders(mergedExpandedFolders))
  }

  const onToggle = (event) => {
    const isMetaKey = event.originalEvent.metaKey || event.originalEvent.ctrlKey
    const newExpandedFolders = event.value
    // what folders have been removed from the expandedFolders
    const removedExpandedFolders = Object.keys(expandedFolders).filter(
      (id) => !newExpandedFolders[id],
    )

    // find ones that are added
    const addedExpandedFolders = Object.keys(newExpandedFolders).filter(
      (id) => !expandedFolders[id],
    )

    // are any removed folders in the focusedFolders?
    const focusedFoldersRemoved = focusedFolders.some((id) => removedExpandedFolders.includes(id))
    if (focusedFoldersRemoved && isMetaKey) {
      // close (remove from expanded) all those folders
      for (const id of focusedFolders) {
        delete newExpandedFolders[id]
      }
    }

    // do you same but for added folders, add them to expandedFolders
    const focusedFoldersAdded = focusedFolders.some((id) => addedExpandedFolders.includes(id))
    if (focusedFoldersAdded && isMetaKey) {
      // add them to expandedFolders
      for (const id of focusedFolders) {
        newExpandedFolders[id] = true
      }
    }

    dispatch(setExpandedFolders(event.value))
  }

  // viewer open
  const viewerIsOpen = useSelector((state) => state.viewer.isOpen)

  const openInViewer = (id, quickView) => {
    if (id && !viewerIsOpen) {
      dispatch(openViewer({ folderId: id, projectName: projectName, quickView }))
    }
  }

  const compareInViewer = useCompareInViewer()
  const compareFolders = (folderIds) =>
    compareInViewer(
      projectName,
      folderIds.map((folderId) => ({ folderId })),
    )

  const tableRef = useRef(null)

  const handleTableKeyDown = useTableKeyboardNavigation({
    tableRef,
    treeData,
    selection: selectedFolders,
    onSelectionChange: ({ object }) => onSelectionChange({ value: object }),
  })

  // Separate handler for non-arrow key events
  const handleKeyDown = (event) => {
    const { key } = event

    if (key === ' ') {
      event.preventDefault()
      const firstSelected = Object.keys(selectedFolders)[0]
      openInViewer(firstSelected, true)
      return
    }

    if (isCompareKey(event) && Object.keys(selectedFolders).length === 2) {
      event.preventDefault()
      compareFolders(Object.keys(selectedFolders))
      return
    }

    // if using arrow keys change selection
    handleTableKeyDown(event)
  }

  const { getBundleAddonVersion } = useGetBundleAddon()
  const hasReviewAddon = !!getBundleAddonVersion('review', { minVersion: '1.0.18' })

  // Context Menu
  // const {openContext, useCreateContextMenu} = useContextMenu()
  // context items
  const ctxMenuItems = (selected = []) => {
    return [
      {
        label: 'Open in viewer',
        icon: 'play_circle',
        shortcut: 'Spacebar',
        command: () => openInViewer(selected[0], false),
      },
      {
        ...COMPARE_MENU_ITEM,
        command: () => compareFolders(selected),
        hidden: !hasReviewAddon || selected.length !== 2,
      },
      {
        label: 'Upload version',
        icon: 'upload',
        command: () => props.onOpenVersionUpload?.({ folderId: selected[0] }),
        disabled: selected.length !== 1,
        hidden: !props.onOpenVersionUpload,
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
  // create the ref and model
  const [ctxMenuShow] = useCreateContextMenu()

  const onContextMenu = (event) => {
    let newFocused = [...focusedFolders]
    const itemId = event.node.key
    if (itemId && !focusedFolders?.includes(itemId)) {
      newFocused = [itemId]
      // if the selection does not include the clicked node, new selection is the clicked node
      const subTypes = [itemId].map((id) => hierarchyObjectData[id].folderType)
      // set focused folders and remove any focused tasks
      dispatch(setFocusedFolders({ ids: newFocused, subTypes: subTypes }))
    }

    ctxMenuShow(event.originalEvent, ctxMenuItems(newFocused))
  }

  treeData = useTableLoadingData(treeData, isFetching, 15)

  //
  // Render
  //

  const table = useMemo(() => {
    return (
      <TreeTable
        ref={tableRef}
        value={treeData}
        responsive="true"
        scrollable
        scrollHeight="100%"
        selectionMode="multiple"
        selectionKeys={selectedFolders}
        expandedKeys={expandedFolders}
        emptyMessage={isError && 'No Folders Found'}
        onSelectionChange={onSelectionChange}
        onToggle={onToggle}
        onContextMenu={onContextMenu}
        className={clsx('no-row-dividers', { loading: isFetching })}
        rowClassName={(rowData) => ({
          ['id-' + rowData.key]: true,
          compact: true,
          loading: isFetching,
        })}
        pt={{
          root: {
            onFocus: onFocus,
            onKeyDown: handleKeyDown,
          },
        }}
      >
        <Column header="Hierarchy" field="body" expander={true} style={{ width: '100%' }} />
      </TreeTable>
    )
  }, [treeData, selectedFolders, expandedFolders, isFetching, ctxMenuShow])

  if (isError) {
    toast.error(`Unable to load hierarchy. ${error}`)
  }

  return (
    <>
      <Section style={props.style}>
        <Toolbar>
          {/* in a narrow pane the folder types give way before the filter becomes unreadable */}
          <SearchInput
            style={{ flex: '1 1 0', minWidth: 128 }}
            placeholder="Filter folders"
            disabled={!projectName || isFetching}
            value={query}
            onChange={(evt) => setQuery(evt.target.value)}
          />

          <FolderTypeSelect
            value={selectedFolderTypes}
            options={folderTypeList}
            placeholder="Folder types"
            showClear={true}
            optionLabel="label"
            disabled={!projectName || isFetching}
            selectedItemTemplate={selectedTypeTemplate}
            onChange={(e) => setSelectedFolderTypes(e.value || [])}
            style={{ flexBasis: 150, flexShrink: 1, minWidth: 0 }}
          />
        </Toolbar>

        <FlatHeaderTablePanel>
          <DetailsDialog
            projectName={projectName}
            entityType="folder"
            entityIds={focusedFolders}
            visible={showDetail}
            onHide={() => setShowDetail(false)}
          />

          {table}
        </FlatHeaderTablePanel>
      </Section>
      <HierarchyExpandFolders
        parents={parents}
        isSuccess={isSuccess}
        focusedFolders={focusedFolders}
        expandedFolders={expandedFolders}
      />
    </>
  )
}

export default Hierarchy
