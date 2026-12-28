import {
  DetailsPanelFolderFragmentFragment,
  DetailsPanelProductFragmentFragment,
  DetailsPanelRepresentationFragmentFragment,
  DetailsPanelTaskFragmentFragment,
  DetailsPanelVersionFragmentFragment,
  GetDetailsPanelFolderQuery,
  GetDetailsPanelRepresentationQuery,
  GetDetailsPanelTaskQuery,
  GetDetailsPanelVersionQuery,
} from '@shared/api/generated'
import { parseJSONField } from '../overview/parseJSONField'

type DetailsPanelTask = NonNullable<GetDetailsPanelTaskQuery['project']['task']>
type DetailsPanelRepresentation = NonNullable<
  GetDetailsPanelRepresentationQuery['project']['representation']
>
type DetailsPanelVersion = NonNullable<GetDetailsPanelVersionQuery['project']['version']>
type DetailsPanelFolder = NonNullable<GetDetailsPanelFolderQuery['project']['folder']>

export const detailsPanelEntityTypes = ['task', 'version', 'folder', 'representation'] as const
export type DetailsPanelEntityType = (typeof detailsPanelEntityTypes)[number]

type TransformEntityDataArgs = {
  entity: DetailsPanelRepresentation | DetailsPanelTask | DetailsPanelVersion | DetailsPanelFolder
  entityType: DetailsPanelEntityType
  projectName: string
}

type NullableString = string | null | undefined

// return type
export type DetailsPanelEntityData = {
  id: string
  name: string
  label: NullableString
  tags: string[]
  status: string
  updatedAt: string
  createdAt: string
  createdBy?: string | null
  updatedBy?: string | null
  thumbnailHash: string
  attrib: Record<string, string | number>
  hasReviewables?: boolean
  thumbnailId?: string | null | undefined
  path: string
  parents: string[]
  // extra metadata
  entityType: string
  entitySubType?: string
  projectName: string
  // type specific
  // subtasks aren't on the shared fragment (version/rep don't need them); the task entity adds them from its own query
  task?: DetailsPanelTaskFragmentFragment & { subtasks?: DetailsPanelTask['subtasks'] }
  folder?: DetailsPanelFolderFragmentFragment
  product?: DetailsPanelProductFragmentFragment
  version?: DetailsPanelVersionFragmentFragment
  representations?: DetailsPanelRepresentationFragmentFragment[]
  data?: Record<string, any>
}

// takes the data from different entity types and returns a single data model
export const transformDetailsPanelQueriesData = ({
  entity,
  entityType,
  projectName,
}: TransformEntityDataArgs): DetailsPanelEntityData => {
  switch (entityType) {
    case 'task':
      const task = entity as DetailsPanelTask
      return {
        entityType: 'task',
        entitySubType: task.taskType,
        projectName: projectName,
        id: task.id,
        name: task.name,
        label: task.label,
        tags: task.tags,
        status: task.status,
        updatedAt: task.updatedAt as string,
        createdAt: task.createdAt as string,
        createdBy: task.createdBy,
        updatedBy: task.updatedBy,
        thumbnailHash: task.thumbnailHash,
        attrib: parseJSONField(task.allAttrib),
        hasReviewables: task.hasReviewables,
        thumbnailId: task.thumbnailId,
        path: (task.folder?.path || '') + '/' + task.name,
        parents: task.parents,
        folder: task.folder,
        task: {
          id: task.id,
          name: task.name,
          label: task.label,
          assignees: task.assignees,
          taskType: task.taskType,
          subtasks: task.subtasks,
        },
        product: undefined,
        version: task.versions?.edges?.[0]?.node,
        data: parseJSONField(task.data),
      }
    case 'version':
      const version = entity as DetailsPanelVersion
      return {
        entityType: 'version',
        entitySubType: undefined,
        projectName: projectName,
        id: version.id,
        name: version.name,
        label: undefined,
        tags: version.tags,
        status: version.status,
        updatedAt: version.updatedAt as string,
        createdAt: version.createdAt as string,
        createdBy: version.createdBy,
        updatedBy: version.updatedBy,
        thumbnailHash: version.thumbnailHash,
        attrib: parseJSONField(version.allAttrib),
        hasReviewables: version.hasReviewables,
        thumbnailId: version.thumbnailId,
        path:
          (version.product?.folder?.path || '') + '/' + version.product.name + '/' + version.name,
        parents: version.parents,
        folder: version.product?.folder,
        task: version.task ?? undefined,
        product: {
          id: version.product?.id,
          name: version.product?.name,
          productType: version.product?.productType,
          latestVersion: version.product.latestVersion,
        },
        version: {
          version: version.version,
          id: version.id,
          name: version.name,
          updatedAt: version.updatedAt,
          createdAt: version.createdAt,
          productId: version.product.id,
          author: version.author,
          thumbnailId: version.thumbnailId,
        },
        representations: version.representations?.edges?.map((edge) => edge.node) || [],
      }
    case 'folder':
      const folder = entity as DetailsPanelFolder
      return {
        entityType: 'folder',
        entitySubType: folder.folderType,
        projectName: projectName,
        id: folder.id,
        name: folder.name,
        label: folder.label,
        tags: folder.tags,
        status: folder.status,
        updatedAt: folder.updatedAt as string,
        createdAt: folder.createdAt as string,
        createdBy: folder.createdBy,
        updatedBy: folder.updatedBy,
        thumbnailHash: folder.thumbnailHash,
        attrib: parseJSONField(folder.allAttrib),
        hasReviewables: folder.hasReviewables,
        thumbnailId: folder.thumbnailId,
        path: folder.path || '',
        parents: folder.parents,
        folder: {
          id: folder.id,
          name: folder.name,
          label: folder.label,
          folderType: folder.folderType,
          path: folder.path,
        },
        product: undefined,
        version: undefined,
        representations: undefined,
      }
    case 'representation':
      const representation = entity as DetailsPanelRepresentation
      return {
        entityType: 'representation',
        entitySubType: undefined,
        projectName: projectName,
        id: representation.id,
        name: representation.name,
        label: undefined,
        tags: representation.tags,
        status: representation.status,
        updatedAt: representation.updatedAt as string,
        createdAt: representation.createdAt as string,
        thumbnailHash: 'not_supported',
        attrib: parseJSONField(representation.allAttrib),
        hasReviewables: undefined,
        thumbnailId: undefined,
        path:
          (representation.version?.product?.folder?.path || '') +
          '/' +
          (representation.version?.product?.name || '') +
          '/' +
          representation.version?.version +
          '/' +
          representation.name,
        parents: representation.parents,
        version: representation.version,
        product: representation.version.product,
        task: representation.version.task || undefined,
        folder: representation.version.product?.folder,
        representations: undefined,
      }
  }
}
