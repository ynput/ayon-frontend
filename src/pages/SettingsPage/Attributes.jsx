import { toast } from 'react-toastify'
import { useState, useMemo, useEffect } from 'react'
import { Splitter, SplitterPanel } from 'primereact/splitter'
import {
  TablePanel,
  Button,
  Section,
  Toolbar,
  Spacer,
  SaveButton,
} from '@ynput/ayon-react-components'
import SearchInput from '@components/SearchInput'
import { arrayMove } from '@dnd-kit/sortable'
import { AttributeEditor, AttributeEditorForm, AttributesTable } from '@shared/components'
import { useGetAttributeListQuery, useSetAttributeListMutation } from '@shared/api'
import useSearchFilter from '@hooks/useSearchFilter'
import { isEqual } from 'lodash'
import styled from 'styled-components'

const TABLE_COLUMNS = [
  'title',
  'name',
  'type',
  'scope',
  'origin',
  'example',
  'description',
  'inherit',
]
const getAttribute = (attribute) => attribute

const DetailPanel = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
  height: 100%;
  overflow: auto;
  padding: var(--padding-m);
  background-color: var(--md-sys-color-surface-container-low);
  border-radius: var(--border-radius-m);
`

const DetailHeader = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);

  h2 {
    flex: 1;
    margin: 0;
    font-size: 16px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`

// Validation errors point at an index (loc: ['body', 'attributes', 44, 'name']), not a name
const getSaveErrorReason = (err, attributes) => {
  const invalid = err?.data?.errors?.find((e) => e.loc?.[1] === 'attributes')
  if (!invalid) return err?.data?.detail
  const name = attributes[invalid.loc[2]]?.name
  return `${name ? `"${name}" ` : ''}${invalid.loc[3] || ''} ${invalid.msg}`.trim()
}

const Attributes = () => {
  const [attributes, setAttributes] = useState([])
  // by name: edits replace the row object, the selection stays on it
  const [selectedName, setSelectedName] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const { data, isLoading, isError, error, isFetching } = useGetAttributeListQuery()

  const [updateAttributes, { isLoading: updateLoading }] = useSetAttributeListMutation()

  // when new data is loaded come in update local state
  useEffect(() => {
    if (data && !updateLoading && !isFetching) {
      setAttributes(data)
    }
  }, [data, isLoading, isFetching, updateLoading])

  const selectedAttribute = useMemo(
    () => attributes.find((a) => a.name === selectedName) ?? null,
    [attributes, selectedName],
  )

  // the panel edits the selected attribute in the unsaved list; "Save changes" sends it
  const updateSelected = (action) =>
    setAttributes((attrs) =>
      attrs.map((a) =>
        a.name === selectedName ? (typeof action === 'function' ? action(a) : action) : a,
      ),
    )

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

  const onCreate = (attribute) => {
    setAttributes((attrs) => [...attrs, attribute])
    setSelectedName(attribute.name)
    setShowCreate(false)
  }

  // by name: the table may show a filtered part of the list
  const onReorder = (name, targetName) =>
    setAttributes((attrs) => {
      const from = attrs.findIndex((a) => a.name === name)
      const to = attrs.findIndex((a) => a.name === targetName)
      if (from < 0 || to < 0) return attrs
      return arrayMove(attrs, from, to).map((a, position) => ({ ...a, position }))
    })

  const onNewAttribute = () => setShowCreate(true)

  const onDelete = (selected) => {
    if (!selected?.name || Array.isArray(selected)) return
    setAttributes((attrs) => {
      return attrs.filter((attr) => attr.name !== selected.name)
    })
  }

  const searchableFields = ['name', 'data.title', 'scope', 'data.type']

  const [search, setSearch, filteredData] = useSearchFilter(
    searchableFields,
    attributes,
    'attributes',
  )

  const getContextMenu = ([name]) => {
    const selected = attributes.find((a) => a.name === name)
    return [
      {
        label: 'Edit',
        icon: 'edit',
        // the panel shows the selected attribute
        command: () => setSelectedName(selected?.name ?? null),
      },
      {
        label: 'Delete',
        icon: 'delete',
        command: () => onDelete(selected),
        danger: true,
        disabled: selected?.builtin,
      },
    ]
  }

  const selection = useMemo(() => (selectedName ? [selectedName] : []), [selectedName])

  return (
    <>
      <main>
        {showCreate && (
          <AttributeEditor
            attribute={null}
            existingNames={existingAttrNames}
            onEdit={onCreate}
            onHide={() => setShowCreate(false)}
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
          <Splitter
            // flex, not height 100%: the toolbar takes room above, a full height splitter overflows
            style={{ width: '100%', flex: 1, minHeight: 0 }}
            layout="horizontal"
            stateKey="attributes-panels"
            stateStorage="local"
          >
            <SplitterPanel size={65} style={{ display: 'flex', flexDirection: 'column' }}>
              <TablePanel loading={isLoading || updateLoading || isFetching}>
                <AttributesTable
                  data={filteredData}
                  getAttribute={getAttribute}
                  columns={TABLE_COLUMNS}
                  isLoading={isLoading}
                  selection={selection}
                  onSelectionChange={(names) => setSelectedName(names[0] ?? null)}
                  onReorder={onReorder}
                  getContextMenu={getContextMenu}
                  sizingKey="settings-attributes-column-sizing"
                />
              </TablePanel>
            </SplitterPanel>
            <SplitterPanel
              size={35}
              style={{
                minWidth: 400,
                overflow: 'hidden',
                display: selectedAttribute ? 'block' : 'none',
              }}
            >
              {selectedAttribute && (
                <DetailPanel as="aside" aria-label="Attribute editor">
                  <DetailHeader>
                    <h2>{selectedAttribute.data?.title || selectedAttribute.name}</h2>
                    <Button
                      icon="close"
                      variant="text"
                      data-tooltip="Close"
                      onClick={() => setSelectedName(null)}
                    />
                  </DetailHeader>
                  <AttributeEditorForm
                    key={selectedAttribute.name}
                    value={selectedAttribute}
                    onChange={updateSelected}
                    isNew={false}
                    autoFocus={false}
                  />
                </DetailPanel>
              )}
            </SplitterPanel>
          </Splitter>
        </Section>
      </main>
    </>
  )
}

export default Attributes
