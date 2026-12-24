// The details of a workfile, in the look of the details panel of folders, tasks and versions. It is
// not that panel: a workfile has no feed, no tabs and is made and described in the host application.
import { useMemo, useState } from 'react'
import ayonClient from '@/ayon'
import { DetailsPanelAttributesEditor } from '@shared/components/DetailsPanelAttributes'
import type { AttributeField } from '@shared/components/DetailsPanelAttributes'
import { matchesFieldSearch } from '@shared/components/DetailsPanelAttributes/fieldSearch'
import {
  DescriptionSection,
  DetailsRow,
  DetailsSection,
  FieldLabel,
} from '@shared/components/DetailsPanelDetails'
import { EntityPath, type PathSegment } from '@shared/components/EntityPath'
import { PanelTabSearch } from '@shared/components/PanelTabs'
import { TabbedPanel, type PanelTool } from '@shared/components/TabbedPanel'
import { useDetailsPanelMoreMenu } from '@shared/containers/DetailsPanel/components/DetailsPanelMoreMenu'
import getEntityPathData from '@shared/containers/DetailsPanel/helpers/getEntityPathData'
import { LazyDetailsPanelSlideOut } from '@shared/containers/DetailsPanel/LazyDetailsPanel'
import {
  useDetailsPanelContext,
  useGlobalContext,
  useProjectContext,
  useProjectFoldersContext,
} from '@shared/context'
import { copyToClipboard, getCurrentPlatform, replaceRoot } from '@shared/util'
import { useGetAllProjectUsersAsAssigneeQuery, type DetailsPanelEntityData } from '@shared/api'
import { useEntityEditing } from '@shared/components/DetailsPanelDetails/hooks'
import SiteDropdown from '@containers/SiteDropdown'
import { useGetSiteRootsQuery } from '@queries/customRoots'
import { useGetTasksQuery } from '@queries/getTasks'
import { useGetWorkfileByIdQuery } from '@queries/getWorkfiles'
import { useAppDispatch, useAppSelector } from '@state/store'
import { setFocusedWorkfiles } from '@state/context'
import { useDeleteWorkfile } from './useDeleteWorkfile'
import WorkfileDetailsHeader from './WorkfileDetailsHeader'
import * as Styled from './WorkfileDetailsPanel.styled'

const SCOPE = 'workfile'
const NO_ENTITIES: DetailsPanelEntityData[] = []

const field = (name: string, title: string): AttributeField => ({
  name,
  data: { type: 'string', title },
})

const SITE_FIELD = { name: 'site', data: { title: 'Path for site' } }
// what the host application publishes with the workfile
const FILE_FIELDS = [
  field('path', 'Path'),
  field('host', 'Application'),
  field('version', 'Version'),
  field('comment', 'Comment'),
]
const METADATA_FIELDS = [
  field('id', 'Id'),
  field('taskId', 'Task id'),
  field('rootlessPath', 'Path template'),
  field('createdAt', 'Created at'),
  field('createdBy', 'Created by'),
  field('updatedAt', 'Updated at'),
  field('updatedBy', 'Updated by'),
]

interface WorkfileDetailsPanelProps {
  projectName: string
  workfileId: string
}

const WorkfileDetailsPanel = ({ projectName, workfileId }: WorkfileDetailsPanelProps) => {
  const dispatch = useAppDispatch()
  const projectInfo = useProjectContext()
  const { attributes } = useGlobalContext()
  const { folders } = useProjectFoldersContext()
  const { entities: shownEntities } = useDetailsPanelContext()
  const [search, setSearch] = useState('')
  const [selectedSite, setSelectedSite] = useState<string | null>(null)

  // the last workfile's data is not this one's
  const { currentData: workfile, isFetching } = useGetWorkfileByIdQuery({
    projectName,
    id: workfileId,
  })
  const isLoading = !workfile && isFetching
  const { data: users = [] } = useGetAllProjectUsersAsAssigneeQuery({ projectName })
  const { attribAccess } = useEntityEditing({ entities: NO_ENTITIES, entityType: 'workfile' })

  // the workfile's task: the task list's query with the same args, so it comes from the cache
  const folderIds = useAppSelector((state) => state.context.focused.folders)
  const userName = useAppSelector((state) => state.user.name)
  const { data: taskGroups = [] } = useGetTasksQuery(
    { projectName, folderIds, userName },
    { skip: !folderIds.length },
  )
  const task = useMemo(
    () =>
      taskGroups
        .flatMap((group) => group.children || group)
        .find(({ data }) => data.id === workfile?.taskId)?.data,
    [taskGroups, workfile?.taskId],
  )

  const name = workfile?.path.split(/[\\/]/).pop() || ''

  const segments = useMemo<PathSegment[]>(() => {
    if (!name) return []
    const taskEntity = task && {
      entityType: 'task',
      id: task.id,
      name: task.name,
      label: task.label,
      folder: { id: task.folderId },
    }
    const parents = taskEntity
      ? getEntityPathData(
          taskEntity as DetailsPanelEntityData,
          new Map(folders.map((folder) => [folder.id, folder])),
        )
      : []
    return [...parents, { type: 'workfile', label: name, id: workfileId }]
  }, [task, folders, name, workfileId])

  // the server resolves a site's roots for the site's platform, so the path is for that platform
  const site = ayonClient.settings?.sites?.find((s: { id: string }) => s.id === selectedSite)
  const platform = site?.platform || getCurrentPlatform()
  const { currentData: roots = {} } = useGetSiteRootsQuery({
    projectName,
    siteId: selectedSite,
    platform,
  })
  let path = workfile?.path
  if (Object.keys(roots).length) {
    path = replaceRoot(path, roots)
    if (path && platform === 'windows') path = path.replace(/\//g, '\\')
  }

  // a field the host did not publish has no row
  const data = workfile?.data || {}
  const fileForm: Record<string, unknown> = {
    path,
    host: data.host_name,
    version: data.version,
    comment: data.comment,
  }
  const fileFields = FILE_FIELDS.filter(({ name }) => {
    const value = fileForm[name]
    return value !== undefined && value !== null && value !== ''
  })

  const { readableAttributes } = attribAccess
  const attributeFields = useMemo<AttributeField[]>(
    () =>
      attributes
        .filter(({ name, scope }) => scope?.includes('workfile') && name !== 'description')
        .filter(({ name }) => !readableAttributes || readableAttributes.includes(name))
        .map(({ name, data }) => ({ name: `attrib.${name}`, data })),
    [attributes, readableAttributes],
  )
  const attributesForm = Object.fromEntries(
    Object.entries(workfile?.attrib || {}).map(([key, value]) => [`attrib.${key}`, value]),
  )
  const description: string = workfile?.attrib?.description || ''
  const canReadDescription = !readableAttributes || readableAttributes.includes('description')

  const close = () => dispatch(setFocusedWorkfiles([]))
  const deleteWorkfile = useDeleteWorkfile(projectName)
  const moreMenu = useDetailsPanelMoreMenu({
    entityType: 'workfile',
    entityId: workfileId,
    entityLabel: name,
    projectName,
    selectedEntities: [{ entityId: workfileId, entityType: 'workfile', name, projectName }],
  })
  const tools: PanelTool[] = [
    {
      id: 'copy-path',
      icon: 'content_copy',
      label: 'Copy path',
      pinned: true,
      disabled: !path,
      onClick: () => copyToClipboard(path || '', true),
    },
    // the same delete as in the workfile list's menu, which also clears the selection
    ...moreMenu.tools.filter((tool) => tool.id !== 'delete'),
    {
      id: 'delete',
      icon: 'delete',
      label: 'Delete file',
      danger: true,
      disabled: !workfile,
      onClick: () => deleteWorkfile({ id: workfileId, name }),
    },
  ]

  const renderDetails = () => (
    <Styled.Details>
      {canReadDescription &&
        matchesFieldSearch(field('description', 'Description'), description, search) && (
          <DescriptionSection
            description={description}
            isLarge={false}
            isMixed={false}
            enableEditing={false}
            onChange={() => {}}
            isLoading={isLoading}
          />
        )}
      <DetailsSection
        title="File"
        fields={fileFields}
        form={fileForm}
        isLoading={isLoading}
        search={search}
      >
        {matchesFieldSearch(SITE_FIELD, selectedSite, search) && (
          <DetailsRow>
            <FieldLabel name={SITE_FIELD.name} data={SITE_FIELD.data} />
            <SiteDropdown
              value={selectedSite}
              onChange={setSelectedSite}
              allowNull={!!selectedSite}
            />
          </DetailsRow>
        )}
      </DetailsSection>
      <DetailsPanelAttributesEditor
        fields={attributeFields}
        form={attributesForm}
        isLoading={isLoading}
        enableEditing={false}
        projectName={projectName}
        entityType="workfile"
        search={search}
      />
      <DetailsSection
        title="Metadata"
        fields={METADATA_FIELDS}
        form={{ ...workfile, rootlessPath: workfile?.path }}
        isLoading={isLoading}
        users={users}
        search={search}
      />
    </Styled.Details>
  )

  return (
    <Styled.Panel>
      <TabbedPanel
        title={
          <EntityPath
            segments={segments}
            versions={[]}
            projectName={projectName}
            hideProjectName={false}
            isLoading={isLoading}
            entityType="workfile"
            scope={SCOPE}
          />
        }
        tools={tools}
        moreButtonProps={moreMenu.moreButtonProps}
        onClose={close}
        beforeTabs={
          <WorkfileDetailsHeader
            projectName={projectName}
            workfile={workfile}
            workfileId={workfileId}
            name={name}
            users={users}
            isLoading={isLoading}
            writableFields={attribAccess.writableFields}
          />
        }
        tabs={[
          {
            id: 'details',
            label: 'Details',
            icon: 'lists',
            header: {
              searchActive: !!search,
              search: (
                <PanelTabSearch
                  value={search}
                  onChange={setSearch}
                  placeholder="Search attributes and details..."
                />
              ),
            },
            render: renderDetails,
          },
        ]}
        selected="details"
        onChange={() => {}}
      />
      {moreMenu.dialogs}
      {/* a folder or task picked in the path; an open folder panel has its own */}
      {!shownEntities && (
        <LazyDetailsPanelSlideOut projectsInfo={{ [projectName]: projectInfo }} scope={SCOPE} />
      )}
    </Styled.Panel>
  )
}

export default WorkfileDetailsPanel
