import { useMemo, useState, type MouseEvent, type SetStateAction } from 'react'
import { functionalUpdate, type ExpandedState, type RowSelectionState } from '@tanstack/react-table'

import { Button } from '@ynput/ayon-react-components'
import { Badge, EmptyPlaceholder } from '@shared/components'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'

// changed paths by addon key: name|version|variant|site|project
type Changes = Record<string, string[][]>

interface SettingChange {
  id: string
  addonKey: string
  path: string[]
}

interface SettingsChangesTableProps {
  changes?: Changes
  unpins: Changes
  onRevert: (changes: Changes) => void
  // shows the clicked change
  onFocus?: (change: {
    addonName: string
    addonVersion: string
    variant: string
    projectKey: string
    siteId?: string
    path: string[]
  }) => void
}

const SettingsChangesTable = ({
  changes,
  unpins,
  onRevert,
  onFocus,
}: SettingsChangesTableProps) => {
  const [selection, setSelection] = useState<RowSelectionState>({})
  // the addons the user closed: the others, also ones that get their first change, are open
  const [closed, setClosed] = useState<Record<string, boolean>>({})

  const rows = useMemo<SimpleTableRow[]>(() => {
    const revertButton = (addonKey: string, path: string[]) => (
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

  const getExpanded = (closed: Record<string, boolean>) =>
    Object.fromEntries(rows.map(({ id }) => [id, !closed[id]]))
  const setExpanded = (update: SetStateAction<ExpandedState>) =>
    setClosed((closed) => {
      // never `true` (all open), the update gets the record above
      const expanded = functionalUpdate(update, getExpanded(closed)) as Record<string, boolean>
      return { ...closed, ...Object.fromEntries(rows.map(({ id }) => [id, !expanded[id]])) }
    })

  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { rowId, row, selectedRows }) => {
    // an addon has no menu
    if (row.getCanExpand()) return []
    if (!selection[rowId]) setSelection({ [rowId]: true })

    return [
      {
        label: 'Clear selected',
        icon: 'delete',
        command: () => {
          const result: Changes = {}
          for (const { data } of rows.flatMap((addon) => addon.subRows)) {
            if (selectedRows.includes(data.id)) (result[data.addonKey] ??= []).push(data.path)
          }
          onRevert(result)
        },
      },
    ]
  }

  // every click on a change, also on the one already selected, brings the editor to it
  const showChange = (event: MouseEvent, { addonKey, path }: SettingChange) => {
    if (!onFocus) return
    // ctrl / shift build a selection for the context menu, the trash button reverts the change
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    if ((event.target as Element).closest('button')) return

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
              if (row.getCanExpand()) return props.onExpandClick?.(event)
              props.onClick?.(event)
              showChange(event, row.original.data as SettingChange)
            }}
          />
        )}
      </SimpleTable>
    </SimpleTableProvider>
  )
}

export default SettingsChangesTable
