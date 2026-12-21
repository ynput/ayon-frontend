import { useMemo } from 'react'
import { applyMixedChange, type MixedChange } from '@ynput/ayon-react-components'
import {
  DetailsPanelAttributesEditor,
  DetailsPanelAttributesEditorProps,
} from '../DetailsPanelAttributes/DetailsPanelAttributesEditor'
import type { DetailsPanelEntityData } from '@shared/api'
import { useGetActivitiesInfiniteInfiniteQuery, useGetUsersAssigneeQuery } from '@shared/api'
import { DescriptionSection } from './DescriptionSection'
import { DetailsSection } from './DetailsSection'
import { matchesFieldSearch } from '../DetailsPanelAttributes/fieldSearch'
import styled from 'styled-components'
import { useEntityFormData, useEntityFields, useEntityEditing } from './hooks'
import { useDetailsPanelContext, useGlobalContext, useProjectContext } from '@shared/context'
import type { DetailsPanelEntityType } from '@shared/api'
import { confirmProtectedAttribEdits, isEntityAttribProtected } from '@shared/util'
import ActivityReferenceTooltip from '@shared/containers/Feed/components/ActivityReferenceTooltip/ActivityReferenceTooltip'
import useReferenceTooltip from '@shared/containers/Feed/hooks/useReferenceTooltip'

const StyledContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 12px;
  overflow-y: auto;
  padding-right: 8px;
  padding-left: 8px;
`

const DESCRIPTION_FIELD = { name: 'description', data: { title: 'Description' } }

export type DetailsPanelDetailsProps = {
  entities: DetailsPanelEntityData[]
  isLoading: boolean
  /** the tab's search: only the attributes and details whose label, name or value match */
  search?: string
}

export const DetailsPanelDetails = ({
  entities = [],
  isLoading,
  search,
}: DetailsPanelDetailsProps) => {
  const { formData, mixedFields, updateFormData, clearMixedField } = useEntityFormData(
    entities,
    isLoading,
  )

  const { attributes, user } = useGlobalContext()
  const isAdmin = !!user?.data?.isAdmin
  const {
    folderTypes = [],
    taskTypes = [],
    statuses = [],
    tags = [],
    productTypes,
  } = useProjectContext()
  const { openSlideOut } = useDetailsPanelContext()
  const [, setRefTooltip] = useReferenceTooltip()

  // Determine if any selected folder has published versions
  const folderEntities = (entities || []).filter((entity) => entity.entityType === 'folder')
  const { data: versionActivitiesData } = useGetActivitiesInfiniteInfiniteQuery(
    {
      entityIds: folderEntities.map((e) => e.id),
      projectName: formData?.projectName || '',
      referenceTypes: ['origin', 'mention', 'relation'],
      activityTypes: ['version.publish'],
    },
    {
      skip: !formData?.projectName || folderEntities.length === 0,
    },
  )

  const folderHasVersions = Boolean(versionActivitiesData?.pages?.[0]?.activities?.length)

  const entityType = formData?.entityType || 'task'
  const { enableEditing, attribAccess, updateEntity } = useEntityEditing({
    entities,
    entityType,
  })

  const { editableFields, readOnlyFieldsData } = useEntityFields({
    attributes,
    folderTypes,
    taskTypes,
    statuses,
    tags,
    entityType: formData?.entityType,
    folderHasVersions,
    attribAccess,
    isAdmin,
  })

  const authorNames = [formData?.createdBy, formData?.updatedBy].filter(
    (name): name is string => typeof name === 'string' && !!name,
  )
  const { data: authors = [] } = useGetUsersAssigneeQuery(
    { names: authorNames, projectName: formData?.projectName || '' },
    { skip: !authorNames.length || !formData?.projectName },
  )

  const { writableAttributes } = attribAccess
  const enableDescriptionEditing =
    enableEditing && (!writableAttributes || writableAttributes.includes('description'))

  // a version's built-in attributes: admins confirm the change first, others apply right away
  const confirmThen = (key: string, apply: () => void) => {
    const attrib = key.startsWith('attrib.') ? key.replace('attrib.', '') : undefined
    const field = attrib && attributes.find((attribute) => attribute.name === attrib)
    if (!attrib || !isEntityAttribProtected(entityType, field || undefined)) return apply()
    const edits = entities.map((entity) => ({ entityType, entityId: entity.id, attrib }))
    confirmProtectedAttribEdits(edits, attributes).then((accepted) => accepted && apply())
  }

  const handleChange: DetailsPanelAttributesEditorProps['onChange'] = (key, value) =>
    confirmThen(key, () => applyChange(key, value))

  const applyChange: DetailsPanelAttributesEditorProps['onChange'] = (key, value) => {
    if (key === 'tags') {
      if (Array.isArray(value)) {
        // keep as-is
      } else if (value === null || value === undefined || value === '') {
        value = []
      } else {
        value = [String(value)]
      }
    }

    if (key.startsWith('attrib.')) {
      value = {
        [key.replace('attrib.', '')]: value,
      }
      key = 'attrib'
    }

    updateFormData(key, value)
    updateEntity(key, value)
  }

  // a list field of several entities: each keeps its own values, plus or minus the changed ones
  const handleMixedChange = (key: string, change: MixedChange) =>
    confirmThen(key, () => applyListChange(key, change))

  const applyListChange = (key: string, change: MixedChange) => {
    const attribName = key.startsWith('attrib.') ? key.replace('attrib.', '') : undefined
    const getValues = (entity: DetailsPanelEntityData): string[] => {
      const value = attribName ? entity.attrib?.[attribName] : entity.tags
      return Array.isArray(value) ? value.map(String) : []
    }
    const nextValues = new Map(
      entities.map((entity) => [entity.id, applyMixedChange(getValues(entity), change)]),
    )

    updateFormData(key, [...new Set([...nextValues.values()].flat())])
    updateEntity(attribName ? 'attrib' : key, (entityId: string) => {
      const value = nextValues.get(entityId) || []
      return attribName ? { [attribName]: value } : value
    })
  }

  // mention the same users, tasks and versions as the comments of the (first) entity
  const projectName = formData?.projectName || entities[0]?.projectName
  const entityId = entities[0]?.id
  const mentionsContext = useMemo(
    () =>
      projectName && entityId
        ? { projectName, entityType, entityId, productTypes, taskTypes, folderTypes }
        : undefined,
    [projectName, entityType, entityId, productTypes, taskTypes, folderTypes],
  )

  const handleMentionClick = ({ type, id }: { type: string; id: string }) => {
    if (type === 'user' || type === 'team' || !projectName) return
    openSlideOut({ entityId: id, entityType: type as DetailsPanelEntityType, projectName })
  }

  // the same tooltip as mentions in the feed
  const handleMentionHover = (
    { type, id, label }: { type: string; id: string; label: string },
    target: HTMLElement,
  ) => {
    const { x, y, width } = target.getBoundingClientRect()
    setRefTooltip({ id, name: id, type, label, pos: { left: x + width / 2, top: y } })
  }

  const handleDescriptionChange = (description: string) => {
    updateFormData('description', description)
    clearMixedField('description')
    updateEntity('attrib', { description })
  }

  // the description is an attribute too: found by its name or its text
  const showDescription = matchesFieldSearch(DESCRIPTION_FIELD, formData?.description, search)

  return (
    <StyledContainer>
      {/* hidden, not removed: a description being edited keeps its draft */}
      <div hidden={!showDescription}>
        <DescriptionSection
          description={formData?.description || ''}
          isMixed={mixedFields.includes('description')}
          enableEditing={enableDescriptionEditing}
          onChange={handleDescriptionChange}
          isLoading={isLoading}
          mentionsContext={mentionsContext}
          onMentionClick={handleMentionClick}
          onMentionHover={handleMentionHover}
        />
      </div>
      <ActivityReferenceTooltip />

      <DetailsPanelAttributesEditor
        fields={editableFields}
        form={formData || {}}
        mixedFields={mixedFields}
        isLoading={isLoading}
        enableEditing={enableEditing}
        onChange={handleChange}
        onMixedChange={handleMixedChange}
        entities={entities}
        entityType={entityType}
        search={search}
      />

      <DetailsSection
        fields={readOnlyFieldsData}
        form={formData || {}}
        mixedFields={mixedFields}
        isLoading={isLoading}
        users={authors}
        search={search}
      />
    </StyledContainer>
  )
}
