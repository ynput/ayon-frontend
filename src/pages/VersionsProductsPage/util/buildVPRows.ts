import { ProductNode, VersionNode } from '@shared/api/queries'
import {
  createMetaRowId,
  LinksTableData,
  ProductEntityData,
  TableRow,
  VersionEntityData,
} from '@shared/containers'
import { ProjectContextValue } from '@shared/context'

export const HERO_SYMBOL = '★'

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

type LinksMap = Map<string, LinksTableData>

const buildFolderParentEntity = (folder: ProductNode['folder'], linksMap?: LinksMap) => ({
  id: folder.id,
  entityType: 'folder' as const,
  parentId: folder.parentId || undefined,
  name: folder.name,
  label: folder.label || folder.name,
  status: folder.status,
  tags: folder.tags || [],
  createdAt: asString(folder.createdAt),
  createdBy: folder.createdBy,
  updatedAt: asString(folder.updatedAt),
  updatedBy: folder.updatedBy,
  thumbnailHash: folder.thumbnailHash,
  attrib: folder.attrib || {},
  // attrib has the inherited values too
  ownAttrib: folder.ownAttrib,
  subType: folder.folderType || '',
  links: linksMap?.get(folder.id),
})

const buildProductParentEntity = (
  product: VersionNode['product'],
  linksMap?: LinksMap,
): ProductEntityData => ({
  id: product.id,
  entityType: 'product',
  name: product.name,
  label: product.name,
  attrib: product.attrib || {},
  ownAttrib: Object.keys(product.attrib || {}),
  subType: product.productType || '',
  productBaseType: product.productBaseType || '',
  links: linksMap?.get(product.id),
})

const buildFeaturedVersionParentEntity = (
  version: NonNullable<ProductNode['featuredVersion']>,
): VersionEntityData => ({
  id: version.id,
  entityType: 'version',
  name: version.name,
  label: version.name,
  status: version.status,
  tags: version.tags || [],
  createdAt: asString(version.createdAt),
  createdBy: version.createdBy,
  updatedAt: asString(version.updatedAt),
  updatedBy: version.updatedBy,
  thumbnailHash: version.thumbnailHash,
  attrib: { ...version.attrib },
  ownAttrib: Object.keys(version.attrib || {}),
  loadedAttribNames: version.loadedAttribNames,
  version: version.version,
  versionName: version.name,
  author: version.author || '',
  hasReviewables: version.hasReviewables,
  latestComments: version.latestComments || [],
})

export const buildProductTableRow = (
  product: ProductNode,
  subRows: TableRow[],
  getProductType: ProjectContextValue['getProductType'],
  linksMap?: LinksMap,
): TableRow => {
  const primary: ProductEntityData = {
    id: product.id,
    entityType: 'product',
    name: product.name,
    label: product.name,
    status: product.status,
    tags: product.tags || [],
    createdAt: asString(product.createdAt),
    createdBy: product.createdBy,
    updatedAt: asString(product.updatedAt),
    updatedBy: product.updatedBy,
    attrib: { ...product.attrib },
    ownAttrib: Object.keys(product.attrib || {}),
    loadedAttribNames: product.loadedAttribNames,
    subType: product.productType,
    productBaseType: product.productBaseType || '',
    icon: getProductType(product.productType).icon,
    versionsCount: product.versions.length,
    links: linksMap?.get(product.id) ?? {},
  }

  return {
    id: product.id,
    primary,
    parents: {
      folder: buildFolderParentEntity(product.folder, linksMap),
      ...(product.featuredVersion
        ? { version: buildFeaturedVersionParentEntity(product.featuredVersion) }
        : {}),
    },
    subRows,
  }
}

export const buildVersionTableRow = (
  version: VersionNode,
  linksMap?: LinksMap,
): TableRow => ({
  id: version.id,
  primary: {
    id: version.id,
    entityType: 'version',
    name: version.name,
    label: `${version.product.name} - ${version.name} ${version.heroVersionId ? HERO_SYMBOL : ''}`,
    status: version.status,
    tags: version.tags || [],
    createdAt: asString(version.createdAt),
    createdBy: version.createdBy,
    updatedAt: asString(version.updatedAt),
    updatedBy: version.updatedBy,
    thumbnailHash: version.thumbnailHash,
    attrib: { ...version.attrib },
    ownAttrib: Object.keys(version.attrib || {}),
    loadedAttribNames: version.loadedAttribNames,
    version: version.version,
    versionName: version.name,
    author: version.author || '',
    hasReviewables: version.hasReviewables,
    latestComments: version.latestComments || [],
    links: linksMap?.get(version.id) ?? {},
  },
  parents: {
    product: buildProductParentEntity(version.product, linksMap),
    folder: buildFolderParentEntity(version.product.folder, linksMap),
    ...(version.task
      ? {
          task: {
            id: version.task.id,
            entityType: 'task' as const,
            name: version.task.name,
            label: version.task.label || version.task.name,
            subType: version.task.taskType,
            status: version.task.status,
            attrib: version.task.attrib || {},
            ownAttrib: version.task.ownAttrib || Object.keys(version.task.attrib || {}),
            links: linksMap?.get(version.task.id),
          },
        }
      : {}),
  },
})

export const buildEmptyTableRow = (productId: string): TableRow => ({
  id: createMetaRowId(productId, 'empty'),
  primary: {
    id: productId,
    entityType: 'product',
    name: 'No versions',
    label: 'No versions',
    subType: '',
  },
  metaType: 'empty',
})

export const buildErrorTableRow = (productId: string, errorMessage: string): TableRow => ({
  id: createMetaRowId(productId, 'error'),
  primary: {
    id: productId,
    entityType: 'product',
    name: 'Error loading versions',
    label: `Error: ${errorMessage}`,
    subType: '',
  },
  metaType: 'error',
})
