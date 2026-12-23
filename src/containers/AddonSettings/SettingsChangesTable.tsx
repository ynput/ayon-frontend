import { useMemo, useState } from 'react'
import { functionalUpdate } from '@tanstack/react-table'

import { Button } from '@ynput/ayon-react-components'
import { Badge, EmptyPlaceholder } from '@shared/components'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
} from '@shared/containers/SimpleTable'

// onFocus({ addonName, addonVersion, variant, projectKey, siteId, path }) shows the clicked change
const SettingsChangesTable = ({ changes, unpins, onRevert, onFocus }) => {
  const [selection, setSelection] = useState({})
  // the addons the user closed: the others, also ones that get their first change, are open
  const [closed, setClosed] = useState({})

  const rows = useMemo(() => {
    const revertButton = (addonKey, path) => (
      <Button
        variant="text"
        icon="delete"
        style={{ padding: 4 }}
        onClick={() => onRevert({ [addonKey]: [path] })}
      />
    )

    return Object.entries(changes || {})
      .filter(([, addonChanges]) => addonChanges?.length)
      .map(([addonKey, addonChanges]) => {
        const [addonName, addonVersion, variant, siteName, projectName] = addonKey.split('|')
        const label = `${addonName} ${addonVersion}`

        return {
          id: addonKey,
          name: label,
          label,
          badge: (
            <>
              <Badge label={variant} />
              {projectName !== '_' && <Badge color="project" label={projectName} />}
              {siteName !== '_' && <Badge color="site" label={siteName} />}
            </>
          ),
          subRows: addonChanges.map((path) => {
            const id = `${addonKey}|${path.join('|')}`
            const label = path.join(' / ')
            return {
              id,
              name: label,
              label: label + (unpins[addonKey]?.includes(path) ? ' (unpin)' : ''),
              endContent: revertButton(addonKey, path),
              subRows: [],
              data: { id, addonKey, path },
            }
          }),
          data: { id: addonKey },
        }
      })
  }, [changes, unpins, onRevert])

  const getExpanded = (closed) => Object.fromEntries(rows.map(({ id }) => [id, !closed[id]]))
  const setExpanded = (update) =>
    setClosed((closed) => {
      const expanded = functionalUpdate(update, getExpanded(closed))
      return { ...closed, ...Object.fromEntries(rows.map(({ id }) => [id, !expanded[id]])) }
    })

  const getMenuItems = (_e, { rowId, row, selectedRows }) => {
    // an addon has no menu
    if (row.getCanExpand()) return []
    if (!selection[rowId]) setSelection({ [rowId]: true })

    return [
      {
        label: 'Clear selected',
        icon: 'delete',
        command: () => {
          const result = {}
          for (const { data } of rows.flatMap((addon) => addon.subRows)) {
            if (selectedRows.includes(data.id)) (result[data.addonKey] ??= []).push(data.path)
          }
          onRevert(result)
        },
      },
    ]
  }

  // every click on a change, also on the one already selected, brings the editor to it
  const showChange = (event, { addonKey, path }) => {
    if (!onFocus) return
    // ctrl / shift build a selection for the context menu, the trash button reverts the change
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.target.closest('button')) return

    const [addonName, addonVersion, variant, siteName, projectKey] = addonKey.split('|')
    onFocus({
      addonName,
      addonVersion,
      variant,
      projectKey,
      siteId: siteName === '_' ? undefined : siteName,
      path,
    })
  }

  if (!rows.length) {
    return <EmptyPlaceholder className="compact" icon="edit_off" message="No changes" />
  }

  return (
    <SimpleTableProvider
      rowSelection={selection}
      onRowSelectionChange={setSelection}
      expanded={getExpanded(closed)}
      setExpanded={setExpanded}
    >
      <SimpleTable
        data={rows}
        isLoading={false}
        isExpandable
        enableClickToDeselect={false}
        rowContextMenuBuilders={[getMenuItems]}
      >
        {(props, row) => (
          <SimpleTableCellTemplate
            {...props}
            onClick={(event) => {
              // an addon opens and closes
              if (row.getCanExpand()) return props.onExpandClick(event)
              props.onClick(event)
              showChange(event, row.original.data)
            }}
          />
        )}
      </SimpleTable>
    </SimpleTableProvider>
  )
}

export default SettingsChangesTable
