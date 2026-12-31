import { useEffect, useMemo, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import type { ExpandedState } from '@tanstack/react-table'
import { Button, Dropdown, Icon } from '@ynput/ayon-react-components'

import { copyToClipboard, replaceRoot } from '@shared/util'
import { useLocalStorage } from '@shared/hooks'
import SimpleTable, {
  SimpleTableCellTemplate,
  SimpleTableProvider,
  type SimpleTableRow,
  type SimpleTableRowContextMenuBuilder,
} from '@shared/containers/SimpleTable'
import { useEntityActionsMenuItems } from '@shared/containers/Actions/useEntityActionsMenuItems'
import { EmptyPlaceholder } from '@shared/components/EmptyPlaceholder'
import { DetailsDialog } from '@shared/components/DetailsDialog/DetailsDialog'
import versionsToRepresentations from './versionsToRepresentations'
import { useGetProjectAnatomyQuery } from '@shared/api'
import type { DetailsPanelEntityData } from '@shared/api'

const StyledContext = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  min-width: 0;
  padding: 0 var(--padding-s);
  color: var(--md-sys-color-on-surface-variant);

  .path {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
`

// title row: section title on the left, grouping controls top right
const StyledHeader = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  min-height: 32px;

  h4 {
    margin: 0;
  }

  .group-controls {
    display: flex;
    align-items: center;
    gap: var(--base-gap-small);
    margin-left: auto;
    flex-shrink: 0;
  }
`

// compact "Group by" value, matching the products toolbar group by dropdown
const StyledGroupByValue = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  height: 100%;
  padding: 0 8px;
  white-space: nowrap;
`

const StyledType = styled.span`
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: var(--border-radius-m);
  background-color: var(--md-sys-color-surface-container-highest);
  color: var(--md-sys-color-on-surface);
  font-size: 12px;
`

type RepContext = { folderName?: string; productName?: string; productType?: string }

type Representation = ReturnType<typeof versionsToRepresentations>[number]

type GroupBy = 'version' | 'name'

const GROUP_BY_OPTIONS = [
  { value: 'version', label: 'Version', icon: 'layers' },
  { value: 'name', label: 'Representation', icon: 'description' },
]

const CONTEXT_FIELDS = ['folderName', 'productName', 'productType'] as const

const contextPath = (r: RepContext) => [r.folderName, r.productName].filter(Boolean).join(' / ')

// a version's row: the context that differs between the selected versions, then its name
const versionRow = (context: RepContext, versionName: string, badges: ReactNode[] = []) => {
  const path = contextPath(context)
  return {
    name: [path, versionName].filter(Boolean).join(' · '),
    label: path || versionName,
    icon: 'layers',
    badge: (
      <>
        {path && <span>{versionName}</span>}
        {context.productType && <StyledType>{context.productType}</StyledType>}
        {badges}
      </>
    ),
  }
}

const FileCount = ({ count = 0 }: { count?: number }) => (
  <span>{`${count} file${count === 1 ? '' : 's'}`}</span>
)

type Props = {
  entities: DetailsPanelEntityData[]
  // section title; when set, the grouping controls sit on the title row (top right)
  title?: string
}

export const RepresentationsList = ({ entities = [], title }: Props) => {
  // merge all entities data into one array of entities
  const representations = useMemo(() => versionsToRepresentations(entities) || [], [entities])

  const [showDetail, setShowDetail] = useState<false | string>(false)
  const showDetailProjectName = representations.find((rep) => rep.id === showDetail)?.projectName

  const [selected, setSelected] = useState<string>()

  // folder / product / product type that every representation shares are shown
  // once above the table; only the parts that differ are shown per version group
  const sharedContext = useMemo(() => {
    const first = representations[0]
    if (!first) return null
    const shared: RepContext = {}
    for (const field of CONTEXT_FIELDS) {
      if (representations.every((rep) => rep[field] === first[field])) shared[field] = first[field]
    }
    return shared
  }, [representations])

  const [groupBy, setGroupBy] = useLocalStorage<GroupBy>('representationsList-groupBy', 'name')

  const isMultiVersion = useMemo(
    () => new Set(representations.map((rep) => rep.versionId)).size > 1,
    [representations],
  )

  // one version -> flat list; several versions -> grouped by version or by representation name
  const rows = useMemo((): SimpleTableRow[] => {
    const representationRow = (rep: Representation): SimpleTableRow => ({
      id: rep.id,
      name: rep.name,
      label: rep.name,
      icon: 'description',
      badge: <FileCount count={rep.fileCount} />,
      subRows: [],
      data: { id: rep.id },
    })

    if (!isMultiVersion) return representations.map(representationRow)

    // only keep context fields that differ between the selected versions
    const ownContext = (rep: Representation) => {
      const own: RepContext = {}
      for (const field of CONTEXT_FIELDS) {
        if (sharedContext?.[field] === undefined) own[field] = rep[field]
      }
      return own
    }

    const groups = new Map<string, Representation[]>()
    for (const rep of representations) {
      const key = (groupBy === 'name' ? rep.name : rep.versionId) || ''
      groups.set(key, [...(groups.get(key) || []), rep])
    }

    return [...groups.entries()].map(([key, reps]) => {
      const [first] = reps
      const id = `group-${groupBy}-${key}`
      if (groupBy === 'version') {
        return {
          id,
          ...versionRow(ownContext(first), first.versionName),
          subRows: reps.map(representationRow),
          data: { id },
        }
      }
      // grouped by name, each child is a version: label it with what differs between versions
      return {
        ...representationRow(first),
        id,
        badge: String(reps.length),
        subRows: reps.map((rep) => ({
          ...representationRow(rep),
          ...versionRow(ownContext(rep), rep.versionName, [
            <FileCount key="files" count={rep.fileCount} />,
          ]),
        })),
        data: { id },
      }
    })
  }, [representations, sharedContext, isMultiVersion, groupBy])

  const isGrouped = rows.some((row) => row.subRows.length)

  // groups start expanded; re-expand when the selection changes
  const [expanded, setExpanded] = useState<ExpandedState>(true)
  useEffect(() => setExpanded(true), [rows])

  const allExpanded =
    expanded === true || rows.every((row) => !row.subRows.length || expanded[row.id])

  const sharedPath = sharedContext ? contextPath(sharedContext) : ''

  const projectName = representations[0]?.projectName

  const { data: anatomy } = useGetProjectAnatomyQuery(
    { projectName: projectName as string },
    { skip: !projectName },
  )

  const rootsByPlatform = useMemo(() => {
    const roots = anatomy?.roots ?? []
    const build = (platform: 'windows' | 'linux' | 'darwin') =>
      Object.fromEntries(roots.filter((r) => r[platform]).map((r) => [r.name, r[platform]]))
    return { windows: build('windows'), darwin: build('darwin'), linux: build('linux') }
  }, [anatomy])

  const copyRepPath = (id: string, platform: 'windows' | 'darwin' | 'linux') => {
    const rootless = representations.find((rep) => rep.id === id)?.files?.[0]
    if (!rootless) return
    const resolved = replaceRoot(rootless, rootsByPlatform[platform])
    if (!resolved || /\{root\[.*?\]\}/.test(resolved)) return
    copyToClipboard(resolved, true)
  }

  const buildActionsItems = useEntityActionsMenuItems()
  const getMenuItems: SimpleTableRowContextMenuBuilder = (_e, { rowId: id, row }) => {
    // a group has no menu
    if (row.getCanExpand()) return []
    setSelected(id)

    return [
      {
        label: 'Representation detail',
        command: () => setShowDetail(id),
        icon: 'database',
      },
      ...buildActionsItems([{ id, projectName: projectName ?? '', entityType: 'representation' }]),
      {
        label: 'Copy path',
        icon: 'content_copy',
        items: [
          { label: 'Copy Windows path', command: () => copyRepPath(id, 'windows') },
          { label: 'Copy Mac path', command: () => copyRepPath(id, 'darwin') },
          { label: 'Copy Linux path', command: () => copyRepPath(id, 'linux') },
        ],
      },
    ]
  }

  return (
    <>
      {(title || isGrouped) && (
        <StyledHeader>
          {title && <h4>{title}</h4>}
          {isGrouped && (
            <div className="group-controls">
              <Dropdown
                value={[groupBy]}
                options={GROUP_BY_OPTIONS}
                onChange={(value) => value[0] && setGroupBy(value[0] as GroupBy)}
                align="right"
                valueTemplate={(_value, _selected, isOpen) => (
                  <StyledGroupByValue>
                    <span>Group by</span>
                    <Icon icon={isOpen ? 'expand_less' : 'expand_more'} />
                  </StyledGroupByValue>
                )}
                data-tooltip="Group representations by version or by representation name"
                data-tooltip-delay={0}
              />
              <Button
                variant="text"
                icon={allExpanded ? 'unfold_less' : 'unfold_more'}
                onClick={() => setExpanded(allExpanded ? {} : true)}
                data-tooltip={allExpanded ? 'Collapse all groups' : 'Expand all groups'}
                data-tooltip-delay={0}
              />
            </div>
          )}
        </StyledHeader>
      )}
      {(sharedPath || sharedContext?.productType) && (
        <StyledContext>
          {sharedPath && (
            <span className="path" title={sharedPath}>
              {sharedPath}
            </span>
          )}
          {sharedContext?.productType && <StyledType>{sharedContext.productType}</StyledType>}
        </StyledContext>
      )}
      {rows.length ? (
        <SimpleTableProvider
          rowSelection={selected ? { [selected]: true } : {}}
          onRowSelectionChange={(selection) => setSelected(Object.keys(selection)[0])}
          expanded={expanded}
          setExpanded={setExpanded}
        >
          <SimpleTable
            data={rows}
            isLoading={false}
            isExpandable={isGrouped}
            isMultiSelect={false}
            enableClickToDeselect={false}
            rowContextMenuBuilders={[getMenuItems]}
          >
            {(props, row) => (
              <SimpleTableCellTemplate
                {...props}
                pt={{ text: { title: row.original.name } }}
                // a group opens and closes
                onClick={row.getCanExpand() ? props.onExpandClick : props.onClick}
              />
            )}
          </SimpleTable>
        </SimpleTableProvider>
      ) : (
        <EmptyPlaceholder message="No representations found" icon="description" />
      )}

      {showDetail && (
        <DetailsDialog
          projectName={showDetailProjectName}
          entityType={'representation'}
          entityIds={[showDetail]}
          visible={!!showDetail}
          onHide={() => setShowDetail(false)}
        />
      )}
    </>
  )
}
