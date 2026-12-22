import { RefObject, useMemo, useRef } from 'react'
import { union, upperFirst } from 'lodash'
import clsx from 'clsx'
import {
  applyMixedChange,
  DropdownRef,
  getMixedCounts,
  getTextColor,
  type MixedChange,
} from '@ynput/ayon-react-components'

import { EntityPanelUploader } from '@shared/components/EntityPanelUploader/EntityPanelUploader'
import { StackedThumbnails } from '@shared/components/Thumbnail/StackedThumbnails'
import { Actions } from '../../../Actions/Actions'
import type { DetailsPanelProps } from '../../DetailsPanel'
// shared
import { useGetAttributeConfigQuery } from '@shared/api'
import type { Status } from '@shared/api'
import type { DetailsPanelEntityData } from '@shared/api'
import { getPriorityOptions, getSelectableAssignees } from '@shared/util'
import { useScopedStatuses } from '@shared/hooks/useScopedStatuses'
import { useEditProjectTags } from '@shared/hooks/useEditProjectTags'
import { getPillColors } from '@shared/util/pillColors'
import { EnumItemDialog } from '@shared/components/EnumItemDialog'
import { useEntityEditing } from '@shared/components/DetailsPanelDetails/hooks/useEntityEditing'
import { useDetailsPanelContext } from '@shared/context'

import LinkedTaskRow from './LinkedTaskRow'
import * as Styled from './DetailsPanelHeader.styled'
import getThumbnails from '../../helpers/getThumbnails'
import buildEntityTypeIcons from '../../helpers/buildEntityTypeIcons'
import type { ProjectInfo } from '../../helpers/mergeProjectInfo'
import { buildDetailsPanelTitles } from '../../helpers/buildDetailsPanelTitles'
import { PlayableIcon } from '@shared/components/PlayableIcon/PlayableIcon'
import { getFilmstripTarget } from '@shared/components/Filmstrip'

export type EntityTypeIcons = {
  folder: Record<string, string>
  task: Record<string, string>
  product: Record<string, string>
}

type DetailsPanelHeaderProps = {
  entityType: 'folder' | 'task' | 'version' | 'representation'
  entitySubTypes: string[]
  entities: DetailsPanelEntityData[]
  disabledAssignees?: any[]
  users?: any[]
  disabledStatuses?: string[]
  tagsOptions?: any[]
  isFetching?: boolean
  isCompact?: boolean
  onOpenViewer: (args: any) => void
  onEntityFocus: DetailsPanelProps['onEntityFocus']
  projectInfo: ProjectInfo
  thumbnailInputRef: RefObject<HTMLInputElement>
  versionsInputRef: RefObject<HTMLInputElement>
  /**
   * a preview (DetailsPanel isPreview): the thumbnail across the top, the status next to the name,
   * read only, and the thumbnail scrubs its filmstrip without opening the viewer
   */
  isPreview?: boolean
}

const DetailsPanelHeader = ({
  entityType,
  entitySubTypes,
  entities = [],
  disabledAssignees = [],
  users = [],
  disabledStatuses,
  tagsOptions = [],
  isFetching,
  isCompact = false,
  projectInfo,
  onOpenViewer,
  onEntityFocus,
  thumbnailInputRef,
  versionsInputRef,
  isPreview = false,
}: DetailsPanelHeaderProps) => {
  const { useSearchParams, useNavigate, bundleMode } = useDetailsPanelContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tagsSelectRef = useRef<DropdownRef>(null)

  const entityTypeIcons = useMemo(() => buildEntityTypeIcons(projectInfo), [projectInfo])

  const statuses = useScopedStatuses(
    entities.map((entity) => entity.projectName),
    [entityType],
  )

  // for selected entities, get flat list of assignees (tasks) or authors (versions)
  const entityUsers: string[] = useMemo(() => {
    if (entityType === 'task') {
      return union(...entities.map((e) => e.task?.assignees || []))
    }
    if (entityType === 'version') {
      return union(
        ...entities.map((e) => {
          const a = e.version?.author
          return Array.isArray(a) ? a : a ? [a] : []
        }),
      )
    }
    return []
  }, [entities, entityType])

  let firstEntity = entities[0]
  // If there's no data return null
  const isLoading = entities.length === 0 || !firstEntity || isFetching
  // placeholder entity
  if (!firstEntity) {
    firstEntity = {
      parents: [],
      id: 'placeholder',
      name: 'loading...',
      label: 'loading...',
      entityType,
      status: 'loading',
      projectName: 'loading...',
      tags: [],
      hasReviewables: false,
      attrib: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      path: '',
    }
  }

  const projectName = entities.length > 1 ? undefined : firstEntity?.projectName

  const entityIds = entities
    .filter((e) => e.projectName === firstEntity?.projectName && e.id)
    .map((entity) => entity.id)

  // get priorities
  // get priority attribute so we know the colors and icons for each priority
  const { data: priorityAttrib } = useGetAttributeConfigQuery({ attributeName: 'priority' })
  const priorities = getPriorityOptions(priorityAttrib, entityType)

  const thumbnails = useMemo(
    () => getThumbnails(entities, entityType, entityTypeIcons),
    [entities, entityType, entityTypeIcons],
  )

  const statusesValue = useMemo(() => entities.map((t) => t.status), [entities])
  const priorityValues = useMemo(() => entities.map((t) => t.attrib?.priority), [entities])
  const tagsValues: string[][] = useMemo(() => entities.map((t) => t.tags), [entities])
  const tagsOptionsObject = useMemo(
    () =>
      tagsOptions.reduce((acc, tag) => {
        acc[tag.name] = tag
        return acc
      }, {}),
    [tagsOptions],
  )
  const allTags = useMemo(() => union(...tagsValues), [tagsValues])

  // new tags go to the project anatomy, when the entities are of one project
  const isSingleProject = entities.every((e) => e.projectName === firstEntity?.projectName)
  const projectTags = useEditProjectTags(
    isSingleProject ? firstEntity?.projectName : undefined,
    tagsOptions,
  )
  const isMultiple = entities.length > 1
  // several entities: tags and assignees are added to or removed from each of them
  const tagsCounts = useMemo(() => getMixedCounts(tagsValues), [tagsValues])
  const assigneesCounts = useMemo(
    () => getMixedCounts(entities.map((e) => e.task?.assignees || [])),
    [entities],
  )
  const isPlayable = !isMultiple && !!firstEntity?.hasReviewables
  const isThumbnailClickable = thumbnails.length === 1

  const { attribAccess, updateEntity } = useEntityEditing({
    entities,
    entityType,
  })
  const { writableFields } = attribAccess
  const canEdit = (field: string) =>
    !isPreview && (!writableFields || writableFields.includes(field))
  const canEditStatus = canEdit('status')
  const canEditTags = canEdit('tags')
  const canEditAssignees =
    !isPreview && entityType === 'task' && (!writableFields || writableFields.includes('assignees'))

  const handleUpdate = (field: string, value: any) => {
    if (field !== 'attrib' && writableFields && !writableFields.includes(field)) return
    if (field === 'assignees' && !canEditAssignees) return
    if (value === null || value === undefined) return console.error('value is null or undefined')
    return updateEntity(field, value)
  }

  const handleMixedChange = (field: 'tags' | 'assignees', change: MixedChange) => {
    const values = new Map(
      entities.map((e) => [e.id, (field === 'tags' ? e.tags : e.task?.assignees) || []]),
    )
    if (field === 'tags') projectTags?.addTags(change.add)
    handleUpdate(field, (entityId: string) => applyMixedChange(values.get(entityId) || [], change))
  }

  const handleThumbnailClick = (e?: React.MouseEvent) => {
    let versionIds,
      id = firstEntity.id,
      entityTypeKey = entityType + 'Id'

    if (entityType === 'version' && firstEntity.product?.id) {
      versionIds = [firstEntity.id]
      id = firstEntity.product?.id
      entityTypeKey = 'productId'
    }

    if (id) {
      // open the scrubbed reviewable at the hovered filmstrip frame
      const filmstrip = getFilmstripTarget(e)
      onOpenViewer({
        [entityTypeKey]: id,
        projectName,
        versionIds,
        reviewableIds: filmstrip && [filmstrip.fileId],
        goToPosition: filmstrip?.position,
      })
    }
  }

  const hasUser =
    (entityType === 'task' || entityType === 'version') &&
    (entityUsers.length > 0 || entityType === 'task')

  const usersOptions = [...getSelectableAssignees(users, entityUsers)]
  if (hasUser) {
    // check if all users are in options, otherwise add them
    const allUsers = users.map((u) => u.name)
    const usersToAdd = entityUsers.filter((u) => !allUsers.includes(u))
    if (usersToAdd.length) {
      usersOptions.push(...usersToAdd.map((u) => ({ name: u, fullName: u })))
    }
  }

  // Get title and subtitle from the imported function
  const { title, subTitle } = buildDetailsPanelTitles(entities, entityType)

  // tags the user can't edit, and all tags in the preview
  const readOnlyTags = (
    <Styled.ReadOnlyTags className="tags-select">
      {union(...tagsValues).length
        ? union(...tagsValues).map((tag) => {
            const color = tagsOptionsObject[tag]?.color
            return (
              // tinted, as tags are everywhere else
              <span key={tag} style={color ? getPillColors(color, 'tinted') : undefined}>
                {tag}
              </span>
            )
          })
        : '-'}
    </Styled.ReadOnlyTags>
  )
  const status =
    statuses?.length !== 0 && statuses?.find((status) => status.name === statusesValue[0])

  const statusSelect = (
    <Styled.StatusSelect
      value={statusesValue}
      options={statuses || []}
      disabledValues={disabledStatuses}
      disableOpen={!canEditStatus}
      invert
      style={{ maxWidth: 'unset' }}
      onChange={(value) => handleUpdate('status', value)}
      className={clsx('status-select', { loading: isLoading })}
      align={isCompact || isPreview ? 'right' : 'left'}
      $textColor={getTextColor(status !== undefined ? (status as Status).color : '#OOO')}
    />
  )

  const thumbnail = (
    <div style={{ position: 'relative' }} className={clsx({ 'wide-thumbnail': isPreview })}>
      <StackedThumbnails
        isLoading={isLoading}
        shimmer={isLoading}
        thumbnails={thumbnails}
        onClick={isThumbnailClickable && !isPreview ? handleThumbnailClick : undefined}
        hoverIcon={isPlayable && !isPreview ? 'play_circle' : undefined}
        filmstrip={isPlayable}
      />
      {isPlayable && <PlayableIcon />}
    </div>
  )

  return (
    <Styled.HeaderContainer>
      <EntityPanelUploader
        entities={entities}
        entityType={entityType}
        projectName={projectName}
        thumbnailInputRef={thumbnailInputRef}
        versionsInputRef={versionsInputRef}
        onVersionCreated={(id) => onEntityFocus?.(id, 'version')}
      >
        {isPreview ? thumbnail : <></>}
        <Styled.Grid className={clsx('details-panel-header', { isCompact, isPreview })}>
          <Styled.Header
            className={clsx('titles', { isCompact, loading: isLoading }, 'no-shimmer')}
          >
            {!isPreview && thumbnail}
            <Styled.Content className={clsx({ loading: isLoading })}>
              <Styled.Title>
                <h2>{title}</h2>
                {canEditTags ? (
                  <>
                    <Styled.TagsSelect
                      ref={tagsSelectRef}
                      value={union(...tagsValues)}
                      tags={tagsOptionsObject}
                      options={[]}
                      editable
                      editor
                      onChange={(value) => {
                        projectTags?.addTags(value.filter((tag) => !allTags.includes(tag)))
                        handleUpdate('tags', value)
                      }}
                      mixedCounts={isMultiple ? tagsCounts : undefined}
                      mixedTotal={entities.length}
                      mixedLabel={`${entityType}s`}
                      onMixedChange={(change) => handleMixedChange('tags', change)}
                      onEditOption={projectTags?.onEditOption}
                      editOptionTooltip="Change the colour in the project tags"
                      align="right"
                      styleDropdown={{ display: isLoading ? 'none' : 'unset' }}
                      className="tags-select"
                      itemClassName="details-tag"
                    />
                    {projectTags && <EnumItemDialog {...projectTags.dialog} />}
                  </>
                ) : (
                  !isPreview && readOnlyTags
                )}
              </Styled.Title>
              <div className="sub-title">
                {/* "Folder · Shot", but "Folder" alone when the type is the entity type */}
                {subTitle?.toLowerCase() !== entityType?.toLowerCase() && (
                  <span className="entity-type">{upperFirst(entityType)} ·</span>
                )}
                <h3>{subTitle}</h3>
              </div>
              {/* the preview: the tags on their own row, so the name stays readable */}
              {isPreview && allTags.length > 0 && (
                <div className="preview-tags">{readOnlyTags}</div>
              )}
              {entityType === 'version' && !isMultiple && !isLoading && firstEntity && (
                <LinkedTaskRow
                  key={firstEntity.id}
                  entity={firstEntity}
                  taskTypes={projectInfo.taskTypes}
                />
              )}
            </Styled.Content>
            {isPreview && <div className="preview-status">{statusSelect}</div>}
          </Styled.Header>
          {!isPreview && statusSelect}
          {!isCompact &&
            (!hasUser || isLoading ? (
              <div></div>
            ) : (
              <Styled.AssigneeSelect
                value={entityUsers}
                options={usersOptions}
                disabledValues={disabledAssignees.map((u) => (typeof u === 'string' ? u : u.name))}
                isMultiple={isMultiple && entityUsers.length > 1 && entityType === 'task'}
                readOnly={!canEditAssignees}
                emptyMessage={canEditAssignees ? 'Assign user' : '-'}
                align="right"
                onChange={(value) => handleUpdate('assignees', value)}
                mixedCounts={isMultiple && entityType === 'task' ? assigneesCounts : undefined}
                mixedTotal={entities.length}
                mixedLabel={`${entityType}s`}
                onMixedChange={(change) => handleMixedChange('assignees', change)}
                className="assignee-select"
                data-tooltip={
                  entityUsers.length ? (entityType === 'task' ? 'Assigned users' : 'Author') : ''
                }
              />
            ))}
          {!isPreview && (
            <Actions
              entities={entities}
              entityType={entityType}
              entitySubTypes={entitySubTypes}
              isLoadingEntity={!!isFetching || !!isLoading}
              searchParams={searchParams}
              bundleMode={bundleMode}
              onSetSearchParams={setSearchParams}
              onNavigate={navigate}
            />
          )}
          {priorities ? (
            <Styled.PriorityEnumDropdown
              options={priorities}
              placeholder="No priority"
              value={priorityValues}
              onChange={(value) => handleUpdate('attrib', { priority: value[0] })}
              align="right"
              disabled={isPreview}
            />
          ) : (
            <div style={{ height: 32 }}></div>
          )}
        </Styled.Grid>
      </EntityPanelUploader>
    </Styled.HeaderContainer>
  )
}

export default DetailsPanelHeader
