import { toast } from 'react-toastify'
import { useState, useMemo, useEffect } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import {
  TablePanel,
  Button,
  Section,
  Toolbar,
  Spacer,
  SaveButton,
} from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
import { AttributeEditor, BooleanValue, getUiTypeLabel } from '@shared/components'
import { formatDateTime } from '@shared/util'
import { useGetAttributeListQuery, useSetAttributeListMutation } from '@shared/api'
import { RecordsTable } from '@shared/containers'
import useSearchFilter from '@hooks/useSearchFilter'
import { isEqual } from 'lodash'

const getTypeLabel = ({ data }) => getUiTypeLabel(data?.type, data?.enum, data?.enumResolver)

const COLUMNS = [
  { id: 'name', header: 'Name', accessorKey: 'name', size: 140, minSize: 130 },
  { id: 'title', header: 'Title', accessorFn: (a) => a.data?.title, size: 140 },
  {
    id: 'origin',
    header: 'Origin',
    // built-in first
    accessorFn: (a) => !a.builtin,
    size: 90,
    cell: ({ row }) => (row.original.builtin ? 'Built-in' : 'Custom'),
  },
  {
    id: 'scopes',
    header: 'Scopes',
    accessorKey: 'scope',
    size: 330,
    minSize: 295,
    sortingFn: (a, b) => (a.original.scope?.length ?? 0) - (b.original.scope?.length ?? 0),
  },
  { id: 'type', header: 'Type', accessorFn: getTypeLabel, size: 150 },
  {
    id: 'example',
    header: 'Example',
    accessorFn: ({ data }) =>
      data?.type === 'datetime' ? formatDateTime(data.example) || data.example : data?.example,
    size: 200,
  },
  {
    id: 'description',
    header: 'Description',
    accessorFn: (a) => a.data?.description,
    size: 200,
    meta: { listTableGrow: true },
  },
  {
    id: 'inherit',
    header: 'Inherit',
    accessorFn: (a) => !!a.data?.inherit,
    size: 96,
    cell: ({ getValue }) => <BooleanValue value={getValue()} />,
  },
]

// Validation errors point at an index (loc: ['body', 'attributes', 44, 'name']), not a name
const getSaveErrorReason = (err, attributes) => {
  const invalid = err?.data?.errors?.find((e) => e.loc?.[1] === 'attributes')
  if (!invalid) return err?.data?.detail
  const name = attributes[invalid.loc[2]]?.name
  return `${name ? `"${name}" ` : ''}${invalid.loc[3] || ''} ${invalid.msg}`.trim()
}

const Attributes = () => {
  const [attributes, setAttributes] = useState([])
  const [selectedAttribute, setSelectedAttribute] = useState(null)
  const [showEditor, setShowEditor] = useState(false)
  const { data, isLoading, isError, error, isFetching } = useGetAttributeListQuery()

  const [updateAttributes, { isLoading: updateLoading }] = useSetAttributeListMutation()

  // when new data is loaded come in update local state
  useEffect(() => {
    if (data && !updateLoading && !isFetching) {
      setAttributes(data)
    }
  }, [data, isLoading, isFetching, updateLoading])

  // check for changes
  const isChanges = useMemo(() => {
    if (!data || !attributes) return false
    return !isEqual(data, attributes)
  }, [data, attributes])

  if (isError) {
    toast.error('Unable to load attribute list')
  }

  // used to disallow adding a new attribute with existing name
  // seriously. the syntax is terrible. compare the following:
  // existingAttrNames = [attr.name for attr in attributes] if attributes else []
  const existingAttrNames = useMemo(
    () => (attributes ? attributes.map((i) => i.name) : []),
    [attributes],
  )

  const onSave = async () => {
    await updateAttributes({ setAttributeListModel: { attributes, deleteMissing: true } })
      .unwrap()
      .then(() => {
        toast.success('Attribute set saved')
      })
      .catch((err) => {
        const reason = getSaveErrorReason(err, attributes)
        toast.error(reason ? `Unable to set attributes: ${reason}` : 'Unable to set attributes')
      })
  }

  const onEdit = (attribute) => {
    const index = attributes.findIndex((v) => v.name === attribute.name)
    let newAttributes = [...attributes]
    if (index === -1) {
      // creating new attribute
      newAttributes.push(attribute)
    } else {
      // updating existing attribute
      newAttributes.splice(index, 1, attribute)
    }

    setAttributes(newAttributes)

    setSelectedAttribute(attribute)
    setShowEditor(false)
  }

  // the table can be filtered, so the rows are looked up in the full list
  const onReorderRows = (from, to) => {
    const indexOf = (row) => attributes.findIndex((a) => a.name === filteredData[row].name)
    setAttributes(
      arrayMove(attributes, indexOf(from), indexOf(to)).map((a, position) => ({ ...a, position })),
    )
  }

  const onNewAttribute = () => {
    setSelectedAttribute(null)
    setShowEditor(true)
  }

  const onDelete = (selected) => {
    if (!selected) return
    setAttributes((attrs) => attrs.filter((attr) => attr.name !== selected.name))
    if (selected.name === selectedAttribute?.name) setSelectedAttribute(null)
  }

  const openEditor = (attribute) => {
    setSelectedAttribute(attribute)
    setShowEditor(true)
  }

  const searchableFields = ['name', 'data.title', 'scope', 'data.type']

  const [search, setSearch, filteredData] = useSearchFilter(
    searchableFields,
    attributes,
    'attributes',
  )

  const getAttribute = (name) => attributes.find((a) => a.name === name)

  const getMenuItems = (_e, { rowId }) => {
    const attribute = getAttribute(rowId)
    return [
      { label: 'Edit', icon: 'edit', command: () => openEditor(attribute) },
      {
        label: 'Delete',
        icon: 'delete',
        command: () => onDelete(attribute),
        danger: true,
        disabled: attribute?.builtin,
      },
    ]
  }

  return (
    <>
      <main>
        {showEditor && (
          <AttributeEditor
            attribute={selectedAttribute}
            existingNames={existingAttrNames}
            onEdit={onEdit}
            onHide={() => setShowEditor(false)}
          />
        )}
        <Section>
          <Toolbar>
            <Button label="Add attribute" icon="add" onClick={onNewAttribute} />
            <Button
              label="Delete attribute"
              icon="delete"
              disabled={!selectedAttribute || selectedAttribute.builtin}
              onClick={() => onDelete(selectedAttribute)}
            />
            <SearchInput
              style={{ flex: '0 1 320px', minWidth: 160 }}
              placeholder="Filter attributes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Spacer />
            {isChanges && 'Unsaved changes'}
            <Button
              label="Clear changes"
              icon="clear"
              disabled={!isChanges}
              onClick={() => setAttributes(data)}
            />
            <SaveButton
              label="Save changes"
              onClick={onSave}
              active={isChanges}
              saving={updateLoading}
            />
          </Toolbar>
          <TablePanel>
            <RecordsTable
              ariaLabel="Attributes"
              data={filteredData}
              columns={COLUMNS}
              getRowId={(a) => a.name}
              isLoading={isLoading}
              loadingRows={30}
              emptyMessage="No attributes found"
              enableSorting
              onReorderRows={onReorderRows}
              selectedRows={selectedAttribute ? [selectedAttribute.name] : []}
              onSelectedRowsChange={([name]) => setSelectedAttribute(getAttribute(name))}
              onRowDoubleClick={(_e, { rowId }) => openEditor(getAttribute(rowId))}
              selectOnContextMenu={false}
              rowContextMenuBuilders={[getMenuItems]}
            />
          </TablePanel>
        </Section>
      </main>
    </>
  )
}

export default Attributes
