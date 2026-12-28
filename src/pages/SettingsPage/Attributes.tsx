import { toast } from 'react-toastify'
import { useState, useMemo, useEffect, type SetStateAction } from 'react'
import { SplitterPanel } from '@shared/components/Splitter'
import { TablePanel, Button, Section, Toolbar, SaveButton } from '@ynput/ayon-react-components'
import { arrayMove } from '@dnd-kit/sortable'
import {
  AttributeEditor,
  AttributeEditorForm,
  AttributeEditorPanel,
  AttributesFilter,
  AttributesTable,
  filterAttributes,
  type AttributeFilterField,
  type AttributeForm,
  type AttributesTableColumn,
} from '@shared/components'
import {
  useGetAttributeListQuery,
  useSetAttributeListMutation,
  type AttributeModel,
} from '@shared/api'
import { isEqual, omit } from 'lodash'
import { JsonParam, useQueryParam } from 'use-query-params'
import DetailsPanelSplitter from '@components/DetailsPanelSplitter'
import { useUnsavedChangesPrompt } from '@containers/AddonSettings/useUnsavedChangesPrompt'

const TABLE_COLUMNS: AttributesTableColumn[] = [
  'title',
  'type',
  'scope',
  'origin',
  'example',
  'description',
  'inherit',
]
const getAttribute = (attribute: AttributeModel) => attribute
const FILTER_FIELDS: AttributeFilterField[] = ['scope', 'type', 'origin', 'inherit']
const FILTER_SOURCE = { getAttribute }

// Validation errors point at an index (loc: ['body', 'attributes', 44, 'name']), not a name
interface SaveError {
  data?: { detail?: string; errors?: { loc: (string | number)[]; msg: string }[] }
}

const getSaveErrorReason = (err: SaveError, attributes: AttributeModel[]) => {
  const invalid = err?.data?.errors?.find((e) => e.loc?.[1] === 'attributes')
  if (!invalid) return err?.data?.detail
  const name = attributes[Number(invalid.loc[2])]?.name
  return `${name ? `"${name}" ` : ''}${invalid.loc[3] || ''} ${invalid.msg}`.trim()
}

const Attributes = () => {
  const [attributes, setAttributes] = useState<AttributeModel[]>([])
  // by name: edits replace the row object, the selection stays on it
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  // names of the rows dragged since the last save
  const [movedNames, setMovedNames] = useState<string[]>([])
  // "Clear changes" remounts the open form, its fields hold state of their own
  const [clearCount, setClearCount] = useState(0)
  const { data, isLoading, isError, isFetching } = useGetAttributeListQuery()

  const [updateAttributes, { isLoading: updateLoading, isError: saveFailed, reset: resetSave }] =
    useSetAttributeListMutation()

  // when new data is loaded come in update local state
  // not after a failed save: the unsaved edits stay, to correct them and save again
  useEffect(() => {
    if (data && !updateLoading && !isFetching && !saveFailed) {
      setAttributes(data)
      setMovedNames([])
    }
  }, [data, isLoading, isFetching, updateLoading, saveFailed])

  const selectedAttribute = useMemo(
    () => attributes.find((a) => a.name === selectedName) ?? null,
    [attributes, selectedName],
  )

  // the panel edits the selected attribute in the unsaved list; "Save changes" sends it
  const updateSelected = (action: SetStateAction<AttributeForm>) =>
    setAttributes((attrs) =>
      attrs.map((a) =>
        a.name === selectedName
          ? ((typeof action === 'function' ? action(a) : action) as AttributeModel)
          : a,
      ),
    )

  // check for changes
  const isChanges = useMemo(() => {
    if (!data || !attributes) return false
    return !isEqual(data, attributes)
  }, [data, attributes])

  // marks the rows with unsaved changes. Moving one row shifts the position of others: only the
  // dragged ones are marked, and only while they are away from their saved place
  const changedNames = useMemo(() => {
    const saved = new Map(
      (data ?? []).map((attribute, index) => [attribute.name, { attribute, index }]),
    )
    const isChanged = (attribute: AttributeModel, index: number) => {
      const before = saved.get(attribute.name)
      if (!before) return true
      if (movedNames.includes(attribute.name) && before.index !== index) return true
      return !isEqual(omit(before.attribute, 'position'), omit(attribute, 'position'))
    }
    return new Set(attributes.filter(isChanged).map((attribute) => attribute.name))
  }, [data, attributes, movedNames])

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

  const onCreate = (attribute: AttributeForm) => {
    // the server gives an attribute without a position one
    setAttributes((attrs) => [...attrs, attribute as AttributeModel])
    setSelectedName(attribute.name)
    setShowCreate(false)
  }

  // by name: the table may show a filtered part of the list
  const onReorder = (name: string, targetName: string) => {
    setMovedNames((names) => [...names, name])
    setAttributes((attrs) => {
      const from = attrs.findIndex((a) => a.name === name)
      const to = attrs.findIndex((a) => a.name === targetName)
      if (from < 0 || to < 0) return attrs
      return arrayMove(attrs, from, to).map((a, position) => ({ ...a, position }))
    })
  }

  const onClear = () => {
    setAttributes(data ?? [])
    setMovedNames([])
    setClearCount((count) => count + 1)
    resetSave()
  }

  useUnsavedChangesPrompt(isChanges, {
    onLeave: onClear,
    message: 'The attributes have unsaved changes. Leave the page and lose them?',
  })

  const onNewAttribute = () => setShowCreate(true)

  const onDelete = (selected?: AttributeModel) => {
    if (!selected?.name) return
    setAttributes((attrs) => {
      return attrs.filter((attr) => attr.name !== selected.name)
    })
  }

  const [urlFilters, setUrlFilters] = useQueryParam('filter-attributes', JsonParam)
  const filters = useMemo(() => (Array.isArray(urlFilters) ? urlFilters : []), [urlFilters])
  const filteredData = useMemo(
    () => filterAttributes(attributes, filters, FILTER_SOURCE),
    [attributes, filters],
  )

  const getContextMenu = ([name]: string[]) => {
    const selected = attributes.find((a) => a.name === name)
    return [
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
            // the dialog only adds it to the list, "Save changes" saves the list
            createLabel="Add attribute"
          />
        )}
        <Section>
          <Toolbar>
            <Button label="Add attribute" icon="add" variant="filled" onClick={onNewAttribute} />
            <AttributesFilter
              data={attributes}
              source={FILTER_SOURCE}
              fields={FILTER_FIELDS}
              filters={filters}
              onChange={(next) => setUrlFilters(next.length ? next : undefined)}
            />
            {isChanges && 'Unsaved changes'}
            <Button label="Clear changes" icon="close" disabled={!isChanges} onClick={onClear} />
            <SaveButton
              label="Save changes"
              onClick={onSave}
              active={isChanges}
              saving={updateLoading}
            />
          </Toolbar>
          <DetailsPanelSplitter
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
                  getIsRowChanged={(attribute) => changedNames.has(attribute.name)}
                  sizingKey="settings-attributes-column-sizing"
                />
              </TablePanel>
            </SplitterPanel>
            <SplitterPanel
              className="details"
              size={35}
              style={{ minWidth: 50, overflow: 'hidden' }}
            >
              {selectedAttribute && (
                <AttributeEditorPanel
                  title={selectedAttribute.data?.title || selectedAttribute.name}
                  onClose={() => setSelectedName(null)}
                  headerActions={
                    !selectedAttribute.builtin && (
                      <Button
                        icon="delete"
                        variant="text"
                        data-tooltip="Delete attribute"
                        aria-label="Delete attribute"
                        onClick={() => onDelete(selectedAttribute)}
                      />
                    )
                  }
                >
                  <AttributeEditorForm
                    key={`${selectedAttribute.name}-${clearCount}`}
                    value={selectedAttribute}
                    onChange={updateSelected}
                    isNew={false}
                    autoFocus={false}
                  />
                </AttributeEditorPanel>
              )}
            </SplitterPanel>
          </DetailsPanelSplitter>
        </Section>
      </main>
    </>
  )
}

export default Attributes
